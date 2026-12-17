import { NextRequest, NextResponse } from 'next/server';
import {
  getSessionIdFromRequest,
  checkRateLimit,
  recordAndCheckGlobalUsage,
  sanitizeUntrustedContent,
} from '@/lib/session';

export async function POST(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const rate = checkRateLimit(`stt_${sessionId}`, 30);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Speech recognition rate limit exceeded.' }, { status: 429 });
    }

    const formData = await req.formData();
    const audioFile = formData.get('file') as File | null;
    if (!audioFile) {
      return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
    }

    if (audioFile.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: 'Audio recording exceeds 15MB limit' }, { status: 413 });
    }

    const groqKey = process.env.GROQ_API_KEY;
    const sttModel = process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo';
    const usage = await recordAndCheckGlobalUsage('stt');

    if (!groqKey || !usage.withinQuota) {
      return NextResponse.json(
        {
          error: 'Groq Whisper service unavailable or quota reached',
          fallbackRequired: true,
        },
        { status: 503 }
      );
    }

    const upstreamForm = new FormData();
    upstreamForm.append('file', audioFile, audioFile.name || 'recording.webm');
    upstreamForm.append('model', sttModel);
    upstreamForm.append('language', 'en');
    upstreamForm.append('response_format', 'json');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
      },
      body: upstreamForm,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        {
          error: `Transcription provider returned ${res.status}`,
          details: errText.slice(0, 200),
          fallbackRequired: true,
        },
        { status: 502 }
      );
    }

    const data = await res.json();
    const text = sanitizeUntrustedContent(String(data.text || '').trim(), 2000);

    return NextResponse.json({
      text,
      model: sttModel,
      provider: 'groq_whisper',
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        error: err?.message || 'Transcription failed',
        fallbackRequired: true,
      },
      { status: 500 }
    );
  }
}
