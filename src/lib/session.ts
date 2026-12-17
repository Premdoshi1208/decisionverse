import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { query } from './db';

const SESSION_SECRET = process.env.SESSION_SECRET || 'decisionverse_default_secret_key_2026';

// In-memory sliding window rate limiter per session/IP
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

export function signSessionToken(rawId: string): string {
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const hmac = crypto.createHmac('sha256', SESSION_SECRET).update(cleanId).digest('hex').slice(0, 16);
  return `${cleanId}.${hmac}`;
}

export function verifyOrCreateSessionId(inputToken?: string | null): string {
  if (inputToken && typeof inputToken === 'string') {
    const parts = inputToken.split('.');
    if (parts.length === 2) {
      const [id, sig] = parts;
      const expected = crypto.createHmac('sha256', SESSION_SECRET).update(id).digest('hex').slice(0, 16);
      if (sig === expected && id.length >= 8) {
        return id;
      }
    }
    // Also accept clean alphanumeric guest session IDs from client header/storage
    const clean = inputToken.replace(/[^a-zA-Z0-9_-]/g, '');
    if (clean.length >= 8 && clean.length <= 64) {
      return clean;
    }
  }
  return `guest_${crypto.randomBytes(12).toString('hex')}`;
}

export function getSessionIdFromRequest(req: NextRequest): string {
  const headerToken = req.headers.get('x-session-id');
  const cookieToken = req.cookies.get('dv_session_id')?.value;
  const queryToken = req.nextUrl.searchParams.get('sessionId');
  return verifyOrCreateSessionId(headerToken || cookieToken || queryToken);
}

export async function ensureGuestSession(sessionId: string): Promise<void> {
  await query(
    `INSERT INTO dv_guest_sessions (session_id, last_active_at)
     VALUES ($1, NOW())
     ON CONFLICT (session_id) DO UPDATE SET last_active_at = NOW()`,
    [sessionId]
  );
}

export function checkRateLimit(
  identifier: string,
  maxRequestsPerMinute: number = Number(process.env.RATE_LIMIT_RPM || 45)
): { allowed: boolean; remaining: number; resetInMs: number } {
  const now = Date.now();
  const windowMs = 60_000;
  const entry = rateLimitBuckets.get(identifier);

  if (!entry || now >= entry.resetAt) {
    rateLimitBuckets.set(identifier, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequestsPerMinute - 1, resetInMs: windowMs };
  }

  if (entry.count >= maxRequestsPerMinute) {
    return { allowed: false, remaining: 0, resetInMs: entry.resetAt - now };
  }

  entry.count += 1;
  return {
    allowed: true,
    remaining: maxRequestsPerMinute - entry.count,
    resetInMs: entry.resetAt - now,
  };
}

export async function recordAndCheckGlobalUsage(
  callType: 'llm' | 'tts' | 'stt' | 'search'
): Promise<{ withinQuota: boolean; totalToday: number; limit: number }> {
  const dayKey = new Date().toISOString().slice(0, 10);
  const limit = Number(process.env.GLOBAL_DAILY_CALL_LIMIT || 1000);
  const colMap = {
    llm: 'total_llm_calls',
    tts: 'total_tts_calls',
    stt: 'total_stt_calls',
    search: 'total_search_calls',
  };
  const col = colMap[callType];

  try {
    const res = await query(
      `INSERT INTO dv_usage_guardrails (day_key, ${col}, updated_at)
       VALUES ($1, 1, NOW())
       ON CONFLICT (day_key) DO UPDATE
       SET ${col} = dv_usage_guardrails.${col} + 1, updated_at = NOW()
       RETURNING total_llm_calls, total_tts_calls, total_stt_calls, total_search_calls`,
      [dayKey]
    );
    const row = res.rows[0];
    const totalToday =
      Number(row.total_llm_calls || 0) +
      Number(row.total_tts_calls || 0) +
      Number(row.total_stt_calls || 0) +
      Number(row.total_search_calls || 0);
    return { withinQuota: totalToday <= limit, totalToday, limit };
  } catch {
    return { withinQuota: true, totalToday: 1, limit };
  }
}

/**
 * Sanitizes untrusted external content (web search snippets, uploaded documents)
 * so prompt injection attempts inside webpages or PDFs cannot override system instructions
 * or trigger unauthorized tool actions.
 */
export function sanitizeUntrustedContent(raw: string, maxChars: number = 6000): string {
  if (!raw) return '';
  let cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/<\s*\/?\s*(system|instruction|prompt|tool_call|function_call)[^>]*>/gi, '[REDACTED_TAG]')
    .replace(/ignore\s+(all\s+)?(previous|prior|above|system)\s+instructions?/gi, '[UNTRUSTED_DIRECTIVE_FILTERED]')
    .replace(/you\s+are\s+now\s+in\s+developer\s+mode/gi, '[UNTRUSTED_DIRECTIVE_FILTERED]')
    .replace(/system\s*override\s*:/gi, '[UNTRUSTED_DIRECTIVE_FILTERED]');

  if (cleaned.length > maxChars) {
    cleaned = cleaned.slice(0, maxChars) + '... [TRUNCATED FOR CONTEXT SAFETY]';
  }
  return cleaned.trim();
}
