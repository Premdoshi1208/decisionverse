import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { query } from '@/lib/db';
import {
  getSessionIdFromRequest,
  ensureGuestSession,
  sanitizeUntrustedContent,
  checkRateLimit,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    await ensureGuestSession(sessionId);
    const meetingId = req.nextUrl.searchParams.get('meetingId');

    const docsRes = meetingId
      ? await query(
          `SELECT id, filename, mime_type, size_bytes, summary, SUBSTRING(content_text FROM 1 FOR 500) AS preview, created_at
           FROM dv_knowledge_documents
           WHERE session_id = $1 AND (meeting_id = $2 OR meeting_id IS NULL)
           ORDER BY created_at DESC`,
          [sessionId, meetingId]
        )
      : await query(
          `SELECT id, filename, mime_type, size_bytes, summary, SUBSTRING(content_text FROM 1 FOR 500) AS preview, created_at
           FROM dv_knowledge_documents
           WHERE session_id = $1
           ORDER BY created_at DESC`,
          [sessionId]
        );

    return NextResponse.json({ documents: docsRes.rows });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load documents' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const rate = checkRateLimit(`docs_${sessionId}`, 25);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Rate limit exceeded for document uploads.' }, { status: 429 });
    }
    await ensureGuestSession(sessionId);

    const maxBytes = Number(process.env.MAX_UPLOAD_BYTES || 5 * 1024 * 1024);
    const contentType = req.headers.get('content-type') || '';

    let filename = 'strategic_brief.txt';
    let mimeType = 'text/plain';
    let rawText = '';
    let sizeBytes = 0;
    let meetingId: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      meetingId = (formData.get('meetingId') as string) || null;

      if (!file) {
        return NextResponse.json({ error: 'No file provided in multipart upload' }, { status: 400 });
      }
      if (file.size > maxBytes) {
        return NextResponse.json(
          { error: `File exceeds maximum allowed size (${Math.round(maxBytes / 1024 / 1024)}MB)` },
          { status: 413 }
        );
      }

      filename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
      mimeType = file.type || 'text/plain';
      sizeBytes = file.size;

      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);

      if (filename.toLowerCase().endsWith('.pdf') || mimeType === 'application/pdf') {
        try {
          const pdfParse = (await import('pdf-parse')).default;
          const parsed = await pdfParse(buffer);
          rawText = parsed.text || '';
        } catch {
          rawText = buffer.toString('utf-8');
        }
      } else {
        rawText = buffer.toString('utf-8');
      }
    } else {
      const body = await req.json();
      filename = String(body.filename || 'executive_memo.txt').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
      rawText = String(body.content || '');
      sizeBytes = Buffer.byteLength(rawText, 'utf-8');
      meetingId = body.meetingId || null;

      if (sizeBytes > maxBytes) {
        return NextResponse.json({ error: 'Document content exceeds maximum upload size limit' }, { status: 413 });
      }
    }

    const sanitizedText = sanitizeUntrustedContent(rawText, 12000);
    if (!sanitizedText) {
      return NextResponse.json({ error: 'Document content is empty after validation' }, { status: 400 });
    }

    const docId = `doc_${uuidv4().slice(0, 12)}`;
    const summary = sanitizedText.slice(0, 240);

    await query(
      `INSERT INTO dv_knowledge_documents (id, session_id, meeting_id, filename, mime_type, size_bytes, content_text, summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [docId, sessionId, meetingId, filename, mimeType, sizeBytes, sanitizedText, summary]
    );

    return NextResponse.json({
      document: {
        id: docId,
        filename,
        mime_type: mimeType,
        size_bytes: sizeBytes,
        summary,
        preview: sanitizedText.slice(0, 500),
        created_at: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Document upload failed' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionId = getSessionIdFromRequest(req);
    const docId = req.nextUrl.searchParams.get('id');
    if (!docId) {
      return NextResponse.json({ error: 'Document id is required' }, { status: 400 });
    }
    await query(`DELETE FROM dv_knowledge_documents WHERE id = $1 AND session_id = $2`, [docId, sessionId]);
    return NextResponse.json({ ok: true, deletedId: docId });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to delete document' }, { status: 500 });
  }
}
