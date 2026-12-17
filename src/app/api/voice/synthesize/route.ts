import { NextRequest, NextResponse } from 'next/server';
import {
  getSessionIdFromRequest,
  checkRateLimit,
  recordAndCheckGlobalUsage,
} from '@/lib/session';
import { AI_EXECUTIVES, ExecutiveId } from '@/lib/executives';

const VALID_ORPHEUS_VOICES = ['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy'];

export async function POST(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const rate = checkRateLimit(`tts_${sessionId}`, 45);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Voice synthesis rate limit exceeded', fallbackToBrowserTts: true },
        { status: 429 }
      );
    }

    const body = await req.json();
    const rawText = String(body.text || '').trim();
    if (!rawText) {
      return NextResponse.json({ error: 'Text is required for speech synthesis' }, { status: 400 });
    }

    const agentId = (body.agentId || 'cfo') as ExecutiveId;
    const exec = AI_EXECUTIVES[agentId] || AI_EXECUTIVES.cfo;
    const requestedVoice = String(body.voice || exec.orpheusVoice).toLowerCase();
    const voice = VALID_ORPHEUS_VOICES.includes(requestedVoice) ? requestedVoice : exec.orpheusVoice;

    const groqKey = process.env.GROQ_API_KEY;
    const ttsModel = process.env.GROQ_TTS_MODEL || 'canopylabs/orpheus-v1-english';
    const usage = await recordAndCheckGlobalUsage('tts');

    if (!groqKey || !usage.withinQuota) {
      return NextResponse.json(
        {
          error: 'Groq Orpheus TTS unavailable or quota reached',
          fallbackToBrowserTts: true,
          voice,
        },
        { status: 503 }
      );
    }

    // Orpheus performs best on clean conversational sentences up to ~650 chars per chunk
    const cleanInput = rawText
      .replace(/[*#_`~]/g, '')
      .replace(/\s+/g, ' ')
      .slice(0, 680);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);

    const res = await fetch('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ttsModel,
        input: cleanInput,
        voice,
        response_format: 'wav',
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(
        {
          error: `Orpheus TTS HTTP ${res.status}`,
          fallbackToBrowserTts: true,
          voice,
        },
        { status: 502 }
      );
    }

    const audioBuffer = await res.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'no-store',
        'X-Orpheus-Voice': voice,
        'X-Orpheus-Model': ttsModel,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        error: err?.message || 'Speech synthesis failed',
        fallbackToBrowserTts: true,
      },
      { status: 500 }
    );
  }
}
