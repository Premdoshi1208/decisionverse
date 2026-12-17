import { NextRequest, NextResponse } from 'next/server';
import { getSessionIdFromRequest, ensureGuestSession, checkRateLimit } from '@/lib/session';
import { generateFinalDecisionReport } from '@/lib/orchestrator';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const res = await query(
      `SELECT * FROM dv_decision_reports WHERE meeting_id = $1 AND session_id = $2`,
      [params.id, sessionId]
    );
    if (res.rows.length === 0) {
      return NextResponse.json({ error: 'Report not generated yet' }, { status: 404 });
    }
    return NextResponse.json({ report: res.rows[0] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load report' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const rate = checkRateLimit(`report_${sessionId}`, 15);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Rate limit exceeded for report generation.' }, { status: 429 });
    }
    await ensureGuestSession(sessionId);

    const report = await generateFinalDecisionReport({
      meetingId: params.id,
      sessionId,
    });
    return NextResponse.json({ report });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Report generation failed' }, { status: 500 });
  }
}
