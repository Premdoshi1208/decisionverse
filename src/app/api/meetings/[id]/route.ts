import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionIdFromRequest, ensureGuestSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    await ensureGuestSession(sessionId);
    const meetingId = params.id;

    const mRes = await query(
      `SELECT * FROM dv_meetings WHERE id = $1 AND session_id = $2`,
      [meetingId, sessionId]
    );
    if (mRes.rows.length === 0) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 });
    }

    const [messagesRes, toolsRes, sourcesRes, reportRes, docsRes] = await Promise.all([
      query(`SELECT * FROM dv_messages WHERE meeting_id = $1 ORDER BY created_at ASC`, [meetingId]),
      query(`SELECT * FROM dv_tool_calls WHERE meeting_id = $1 ORDER BY created_at ASC`, [meetingId]),
      query(`SELECT * FROM dv_research_sources WHERE meeting_id = $1 ORDER BY created_at DESC`, [meetingId]),
      query(`SELECT * FROM dv_decision_reports WHERE meeting_id = $1 LIMIT 1`, [meetingId]),
      query(
        `SELECT id, filename, mime_type, size_bytes, summary, created_at
         FROM dv_knowledge_documents
         WHERE session_id = $1 AND (meeting_id = $2 OR meeting_id IS NULL)
         ORDER BY created_at DESC`,
        [sessionId, meetingId]
      ),
    ]);

    return NextResponse.json({
      meeting: mRes.rows[0],
      messages: messagesRes.rows,
      toolCalls: toolsRes.rows,
      researchSources: sourcesRes.rows,
      report: reportRes.rows[0] || null,
      documents: docsRes.rows,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to fetch meeting details' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const meetingId = params.id;
    await query(`DELETE FROM dv_meetings WHERE id = $1 AND session_id = $2`, [meetingId, sessionId]);
    return NextResponse.json({ ok: true, deletedMeetingId: meetingId });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to delete meeting' }, { status: 500 });
  }
}
