import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const start = Date.now();
  let dbConnected = false;
  try {
    await query('SELECT 1');
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  return NextResponse.json({
    status: dbConnected ? 'ok' : 'degraded',
    service: 'DecisionVerse AI Executive Boardroom',
    timestamp: new Date().toISOString(),
    latencyMs: Date.now() - start,
    database: dbConnected ? 'connected (Neon PostgreSQL)' : 'disconnected',
    providers: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      geminiModel: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
      groqConfigured: Boolean(process.env.GROQ_API_KEY),
      sttModel: process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
      ttsModel: process.env.GROQ_TTS_MODEL || 'canopylabs/orpheus-v1-english',
      tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
    },
  });
}
