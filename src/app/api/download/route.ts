import { NextRequest, NextResponse } from 'next/server';
import { extractVideoId } from 'youtube-timeline';
import { getMaxVideoDurationSeconds, runDownloadJob } from '@/lib/downloader';
import { parseTrimRange } from '@/lib/format';
import { DownloadFormat, DownloadProgressEvent, VoidtubeError } from '@/types/voidtube';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface DownloadRequestBody {
  url?: unknown;
  title?: unknown;
  format?: unknown;
  start?: unknown;
  end?: unknown;
  duration?: unknown;
}

function isDownloadFormat(value: unknown): value is DownloadFormat {
  return value === 'audio' || value === 'video';
}

function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true' || process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
}

export async function POST(request: NextRequest) {
  if (isDemoMode()) {
    return NextResponse.json(
      {
        code: 'DEMO_MODE_DISABLED',
        error: 'Downloads are disabled in public demo mode. Self-host Voidtube with Docker to enable MP3/MP4 export.',
      },
      { status: 403 },
    );
  }

  let body: DownloadRequestBody;
  try {
    body = (await request.json()) as DownloadRequestBody;
  } catch {
    return NextResponse.json({ code: 'INVALID_INPUT', error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (typeof body.url !== 'string' || !body.url.trim()) {
    return NextResponse.json(
      { code: 'INVALID_INPUT', error: 'A valid YouTube URL or video ID is required.' },
      { status: 400 },
    );
  }

  let videoId: string;
  try {
    videoId = extractVideoId(body.url);
  } catch {
    return NextResponse.json({ code: 'INVALID_INPUT', error: 'Invalid YouTube URL or video ID.' }, { status: 400 });
  }

  if (!isDownloadFormat(body.format)) {
    return NextResponse.json(
      { code: 'INVALID_INPUT', error: 'Format must be either "audio" or "video".' },
      { status: 400 },
    );
  }

  const duration = typeof body.duration === 'number' && Number.isFinite(body.duration) ? body.duration : undefined;

  let range;
  try {
    const startStr = body.start !== undefined && body.start !== null ? String(body.start) : null;
    const endStr = body.end !== undefined && body.end !== null ? String(body.end) : null;
    range = parseTrimRange(startStr, endStr, duration);
  } catch (error) {
    if (error instanceof VoidtubeError) {
      return NextResponse.json({ code: error.code, error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ code: 'INVALID_INPUT', error: 'Invalid trim range.' }, { status: 400 });
  }

  const maxDuration = getMaxVideoDurationSeconds();
  const effectiveDuration = range ? range.end - range.start : duration;
  if (effectiveDuration !== undefined && effectiveDuration > maxDuration) {
    return NextResponse.json(
      {
        code: 'DURATION_LIMIT_EXCEEDED',
        error: `Download exceeds the maximum allowed duration of ${Math.floor(maxDuration / 60)} minutes.`,
      },
      { status: 422 },
    );
  }

  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : videoId;
  const format = body.format;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const writeEvent = (event: DownloadProgressEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // Stream already closed by client.
        }
      };

      try {
        writeEvent({ type: 'progress', stage: 'downloading', progress: 0 });

        const job = await runDownloadJob({
          videoId,
          title,
          format,
          range,
          signal: request.signal,
          onProgress: (update) => {
            writeEvent({
              type: 'progress',
              stage: update.stage,
              progress: update.progress,
            });
          },
        });

        writeEvent({
          type: 'ready',
          jobId: job.jobId,
          filename: job.filename,
          mimeType: job.mimeType,
          size: job.size,
        });
      } catch (error) {
        if (error instanceof VoidtubeError) {
          writeEvent({ type: 'error', code: error.code, message: error.message });
        } else {
          writeEvent({
            type: 'error',
            code: 'DOWNLOAD_FAILED',
            message: 'An unexpected error occurred while preparing your download.',
          });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
