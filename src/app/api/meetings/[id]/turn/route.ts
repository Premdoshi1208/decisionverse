import { NextRequest, NextResponse } from 'next/server';
import { getSessionIdFromRequest, ensureGuestSession, checkRateLimit } from '@/lib/session';
import { executeBoardroomTurn, OrchestratorSSEEvent } from '@/lib/orchestrator';
import { ExecutiveId } from '@/lib/executives';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const sessionId = getSessionIdFromRequest(req);
  const rate = checkRateLimit(`turn_${sessionId}`, 30);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Rate limit reached for boardroom turns. Please wait a few seconds.' },
      { status: 429 }
    );
  }

  await ensureGuestSession(sessionId);
  const meetingId = params.id;

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const userMessage = String(body.message || '');
  const addressedTo = (body.addressedTo || 'all') as ExecutiveId | 'all';
  const streamMode = body.stream !== false;

  if (!streamMode) {
    try {
      const result = await executeBoardroomTurn({
        meetingId,
        sessionId,
        userMessage,
        addressedTo,
      });
      return NextResponse.json(result);
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Turn execution failed' }, { status: 400 });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: OrchestratorSSEEvent) => {
        try {
          const data = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(data));
        } catch {
          // Stream closed by client (e.g. user interrupted)
        }
      };

      try {
        await executeBoardroomTurn({
          meetingId,
          sessionId,
          userMessage,
          addressedTo,
          onEvent: sendEvent,
        });
      } catch (err: any) {
        sendEvent({
          type: 'error',
          timestamp: new Date().toISOString(),
          payload: { message: err?.message || 'Boardroom turn error' },
        });
      } finally {
        try {
          controller.close();
        } catch {
          // Ignore if already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
