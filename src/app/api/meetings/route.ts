import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { query } from '@/lib/db';
import {
  getSessionIdFromRequest,
  ensureGuestSession,
  sanitizeUntrustedContent,
  checkRateLimit,
} from '@/lib/session';
import { AI_EXECUTIVES, ExecutiveId } from '@/lib/executives';

const VALID_EXEC_IDS = Object.keys(AI_EXECUTIVES) as ExecutiveId[];

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    await ensureGuestSession(sessionId);

    const [meetingsRes, reportsRes] = await Promise.all([
      query(
        `SELECT m.*,
          (SELECT COUNT(*)::int FROM dv_messages msg WHERE msg.meeting_id = m.id) AS message_count,
          (SELECT COUNT(*)::int FROM dv_tool_calls tc WHERE tc.meeting_id = m.id) AS tool_count,
          (SELECT id FROM dv_decision_reports rep WHERE rep.meeting_id = m.id LIMIT 1) AS report_id
         FROM dv_meetings m
         WHERE m.session_id = $1
         ORDER BY m.created_at DESC
         LIMIT 50`,
        [sessionId]
      ),
      query(
        `SELECT r.*, m.title AS meeting_title, m.objective AS meeting_objective
         FROM dv_decision_reports r
         JOIN dv_meetings m ON m.id = r.meeting_id
         WHERE r.session_id = $1
         ORDER BY r.created_at DESC
         LIMIT 50`,
        [sessionId]
      ),
    ]);

    return NextResponse.json({
      sessionId,
      meetings: meetingsRes.rows,
      reports: reportsRes.rows,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load meetings' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const rate = checkRateLimit(`create_meeting_${sessionId}`, 20);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Rate limit exceeded. Please wait before creating another meeting.' }, { status: 429 });
    }
    await ensureGuestSession(sessionId);

    const body = await req.json();
    const title = sanitizeUntrustedContent(String(body.title || ''), 200);
    const challenge = sanitizeUntrustedContent(String(body.challenge || ''), 4000);
    const companyContext = sanitizeUntrustedContent(String(body.companyContext || ''), 3000);
    const objective = sanitizeUntrustedContent(String(body.objective || 'Synthesize an actionable executive board decision'), 300);

    if (!title || title.length < 3) {
      return NextResponse.json({ error: 'Meeting title is required (minimum 3 characters).' }, { status: 400 });
    }
    if (!challenge || challenge.length < 10) {
      return NextResponse.json({ error: 'Business challenge description is required (minimum 10 characters).' }, { status: 400 });
    }

    let selectedExecutives: ExecutiveId[] = Array.isArray(body.selectedExecutives)
      ? body.selectedExecutives.filter((id: any) => VALID_EXEC_IDS.includes(id))
      : VALID_EXEC_IDS;

    if (selectedExecutives.length === 0) {
      selectedExecutives = VALID_EXEC_IDS;
    }

    const meetingId = `mtg_${uuidv4().slice(0, 12)}`;
    const maxRounds = Math.min(Math.max(Number(body.maxRounds || process.env.MAX_MEETING_ROUNDS || 8), 2), 12);

    await query(
      `INSERT INTO dv_meetings (
        id, session_id, title, challenge, company_context, objective,
        selected_executives, status, current_stage, completed_stages, round_count, max_rounds
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', 'objective_aligned', '["objective_aligned"]'::jsonb, 0, $8)`,
      [
        meetingId,
        sessionId,
        title,
        challenge,
        companyContext,
        objective,
        JSON.stringify(selectedExecutives),
        maxRounds,
      ]
    );

    // Optional inline document attachment during setup
    if (body.inlineDocument && body.inlineDocument.content) {
      const docId = `doc_${uuidv4().slice(0, 12)}`;
      const docName = String(body.inlineDocument.filename || 'scenario_brief.txt')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 160);
      const docContent = sanitizeUntrustedContent(String(body.inlineDocument.content), 12000);
      await query(
        `INSERT INTO dv_knowledge_documents (id, session_id, meeting_id, filename, mime_type, size_bytes, content_text, summary)
         VALUES ($1, $2, $3, $4, 'text/plain', $5, $6, $7)`,
        [docId, sessionId, meetingId, docName, Buffer.byteLength(docContent, 'utf-8'), docContent, docContent.slice(0, 220)]
      );
    }

    const createdRes = await query(`SELECT * FROM dv_meetings WHERE id = $1`, [meetingId]);
    const res = NextResponse.json({ meeting: createdRes.rows[0], sessionId }, { status: 201 });
    res.cookies.set('dv_session_id', sessionId, {
      httpOnly: false,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to create meeting' }, { status: 500 });
  }
}
