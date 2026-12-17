import { NextRequest, NextResponse } from 'next/server';
import { searchVideoWithTimeline } from '@/lib/youtube';
import { VoidtubeError } from '@/types/voidtube';

export const dynamic = 'force-dynamic';

const MAX_TERM_LENGTH = 300;

export async function GET(request: NextRequest) {
  const term = request.nextUrl.searchParams.get('term')?.trim() ?? '';

  if (!term) {
    return NextResponse.json(
      { code: 'INVALID_INPUT', error: 'Missing required "term" query parameter.' },
      { status: 400 },
    );
  }

  if (term.length > MAX_TERM_LENGTH) {
    return NextResponse.json(
      { code: 'INVALID_INPUT', error: `Search query must be ${MAX_TERM_LENGTH} characters or fewer.` },
      { status: 400 },
    );
  }

  try {
    const result = await searchVideoWithTimeline(term, {
      signal: request.signal,
    });
    return NextResponse.json(result, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    if (error instanceof VoidtubeError) {
      return NextResponse.json({ code: error.code, error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json(
      { code: 'UPSTREAM_ERROR', error: 'Unexpected error while searching YouTube.' },
      { status: 500 },
    );
  }
}
