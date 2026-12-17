import fs from 'node:fs';
import { Readable } from 'node:stream';
import { NextRequest, NextResponse } from 'next/server';
import { getDownloadJob } from '@/lib/downloader';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true' || process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
}

export async function GET(_request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  if (isDemoMode()) {
    return NextResponse.json(
      {
        code: 'DEMO_MODE_DISABLED',
        error: 'Downloads are disabled in public demo mode.',
      },
      { status: 403 },
    );
  }

  const { jobId } = await context.params;
  const job = getDownloadJob(jobId);

  if (!job || !fs.existsSync(job.filePath)) {
    return NextResponse.json(
      { code: 'JOB_NOT_FOUND', error: 'Download expired or not found. Please start a new download.' },
      { status: 404 },
    );
  }

  const asciiFallback = job.filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encodedFilename = encodeURIComponent(job.filename);

  const nodeStream = fs.createReadStream(job.filePath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      'Content-Type': job.mimeType,
      'Content-Length': String(job.size),
      'Content-Disposition': `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodedFilename}`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
