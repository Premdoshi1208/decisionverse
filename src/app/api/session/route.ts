import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  getSessionIdFromRequest,
  ensureGuestSession,
  signSessionToken,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    await ensureGuestSession(sessionId);

    const [sessionRes, countsRes, usageRes] = await Promise.all([
      query(`SELECT * FROM dv_guest_sessions WHERE session_id = $1`, [sessionId]),
      query(
        `SELECT
          (SELECT COUNT(*)::int FROM dv_meetings WHERE session_id = $1) AS meetings_count,
          (SELECT COUNT(*)::int FROM dv_decision_reports WHERE session_id = $1) AS reports_count,
          (SELECT COUNT(*)::int FROM dv_knowledge_documents WHERE session_id = $1) AS docs_count`,
        [sessionId]
      ),
      query(
        `SELECT * FROM dv_usage_guardrails WHERE day_key = $1`,
        [new Date().toISOString().slice(0, 10)]
      ),
    ]);

    const res = NextResponse.json({
      sessionId,
      signedToken: signSessionToken(sessionId),
      profile: sessionRes.rows[0] || { session_id: sessionId, display_name: 'Executive Guest' },
      stats: countsRes.rows[0] || { meetings_count: 0, reports_count: 0, docs_count: 0 },
      usageToday: usageRes.rows[0] || {
        total_llm_calls: 0,
        total_tts_calls: 0,
        total_stt_calls: 0,
        total_search_calls: 0,
      },
      globalDailyLimit: Number(process.env.GLOBAL_DAILY_CALL_LIMIT || 1000),
    });

    res.cookies.set('dv_session_id', sessionId, {
      httpOnly: false,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Session error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    await ensureGuestSession(sessionId);
    const body = await req.json();
    const displayName = String(body.displayName || 'Executive Guest').slice(0, 100);
    const organization = String(body.organization || 'Venture Labs').slice(0, 120);
    const preferences = typeof body.preferences === 'object' && body.preferences ? body.preferences : {};

    await query(
      `UPDATE dv_guest_sessions
       SET display_name = $1, organization = $2, preferences_json = $3, last_active_at = NOW()
       WHERE session_id = $4`,
      [displayName, organization, JSON.stringify(preferences), sessionId]
    );

    return NextResponse.json({ ok: true, sessionId, displayName, organization, preferences });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update session' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    await query(`DELETE FROM dv_decision_reports WHERE session_id = $1`, [sessionId]);
    await query(`DELETE FROM dv_research_sources WHERE session_id = $1`, [sessionId]);
    await query(`DELETE FROM dv_tool_calls WHERE session_id = $1`, [sessionId]);
    await query(`DELETE FROM dv_messages WHERE session_id = $1`, [sessionId]);
    await query(`DELETE FROM dv_meetings WHERE session_id = $1`, [sessionId]);
    await query(`DELETE FROM dv_knowledge_documents WHERE session_id = $1`, [sessionId]);
    await query(`DELETE FROM dv_guest_sessions WHERE session_id = $1`, [sessionId]);

    return NextResponse.json({
      ok: true,
      deletedSessionId: sessionId,
      message: 'All meetings, transcripts, uploaded documents, and reports for this guest session have been permanently deleted.',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to delete session data' }, { status: 500 });
  }
}
