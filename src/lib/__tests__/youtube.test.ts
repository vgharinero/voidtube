import { describe, expect, it, vi } from 'vitest';
import { YouTubeTimelineError } from 'youtube-timeline';
import {
  extractPlayerResponseFromHtml,
  fetchVideoMetadata,
  searchVideoWithTimeline,
  searchYouTubeVideo,
} from '@/lib/youtube';
import { VoidtubeError } from '@/types/voidtube';

vi.mock('youtube-timeline', async (importOriginal) => {
  const actual = await importOriginal<typeof import('youtube-timeline')>();
  return {
    ...actual,
    getTimeline: vi.fn(),
  };
});

import { getTimeline } from 'youtube-timeline';

const mockedGetTimeline = vi.mocked(getTimeline);

// Blender Foundation's Big Buck Bunny (CC-BY 3.0)
const CC_VIDEO_ID = 'aqz-KE-bpKQ';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockWatchHtmlResponse(playerResponse: unknown, status = 200): Response {
  return new Response(
    `<!doctype html><html><script>var ytInitialPlayerResponse = ${JSON.stringify(playerResponse)};</script></html>`,
    { status, headers: { 'Content-Type': 'text/html' } },
  );
}

describe('extractPlayerResponseFromHtml', () => {
  it('extracts balanced JSON even when strings contain braces', () => {
    const html = `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"${CC_VIDEO_ID}","title":"Big Buck Bunny {4K}"}}; var other = {};</script></html>`;
    const parsed = extractPlayerResponseFromHtml(html);
    expect(parsed?.videoDetails?.videoId).toBe(CC_VIDEO_ID);
    expect(parsed?.videoDetails?.title).toBe('Big Buck Bunny {4K}');
  });

  it('returns null when marker is absent', () => {
    expect(extractPlayerResponseFromHtml('<html>no player data</html>')).toBeNull();
  });
});

describe('fetchVideoMetadata', () => {
  it('parses playable video metadata from watch page HTML first', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockWatchHtmlResponse({
        playabilityStatus: { status: 'OK' },
        videoDetails: {
          videoId: CC_VIDEO_ID,
          title: 'Big Buck Bunny 60fps 4K - Official Blender Open Movie',
          author: 'Blender',
          lengthSeconds: '634',
          thumbnail: {
            thumbnails: [
              { url: `https://i.ytimg.com/vi/${CC_VIDEO_ID}/default.jpg`, width: 120 },
              { url: `https://i.ytimg.com/vi/${CC_VIDEO_ID}/maxresdefault.jpg`, width: 1280 },
            ],
          },
        },
      }),
    );

    const result = await fetchVideoMetadata(CC_VIDEO_ID, { fetch: mockFetch });
    expect(result).toEqual({
      videoId: CC_VIDEO_ID,
      title: 'Big Buck Bunny 60fps 4K - Official Blender Open Movie',
      author: 'Blender',
      duration: 634,
      videoURL: `https://www.youtube.com/watch?v=${CC_VIDEO_ID}`,
      thumbnail: `https://i.ytimg.com/vi/${CC_VIDEO_ID}/maxresdefault.jpg`,
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('falls back to Innertube player API when watch HTML lacks embedded JSON', async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<html>consent wall</html>', { status: 200 }))
      .mockResolvedValueOnce(
        mockJsonResponse({
          playabilityStatus: { status: 'OK' },
          videoDetails: {
            videoId: CC_VIDEO_ID,
            title: 'Fallback Title',
            author: 'Blender',
            lengthSeconds: '634',
          },
        }),
      );

    const result = await fetchVideoMetadata(CC_VIDEO_ID, { fetch: mockFetch });
    expect(result.title).toBe('Fallback Title');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('throws VIDEO_UNAVAILABLE when video is private or removed', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockWatchHtmlResponse({
        playabilityStatus: { status: 'ERROR', reason: 'Video unavailable' },
      }),
    );

    await expect(fetchVideoMetadata(CC_VIDEO_ID, { fetch: mockFetch })).rejects.toMatchObject({
      code: 'VIDEO_UNAVAILABLE',
      statusCode: 404,
    });
  });

  it('throws LIVE_VIDEO_UNSUPPORTED for active live streams', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockWatchHtmlResponse({
        playabilityStatus: { status: 'OK' },
        videoDetails: {
          videoId: 'liveStream1',
          title: 'Sample Live Stream',
          lengthSeconds: '0',
          isLiveContent: true,
        },
      }),
    );

    await expect(fetchVideoMetadata('liveStream1', { fetch: mockFetch })).rejects.toMatchObject({
      code: 'LIVE_VIDEO_UNSUPPORTED',
      statusCode: 422,
    });
  });
});

describe('searchYouTubeVideo', () => {
  it('resolves direct YouTube URLs via watch page without invoking search endpoint', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockWatchHtmlResponse({
        playabilityStatus: { status: 'OK' },
        videoDetails: {
          videoId: CC_VIDEO_ID,
          title: 'Big Buck Bunny',
          author: 'Blender',
          lengthSeconds: '634',
        },
      }),
    );

    const result = await searchYouTubeVideo(`https://youtu.be/${CC_VIDEO_ID}?t=10`, { fetch: mockFetch });
    expect(result.videoId).toBe(CC_VIDEO_ID);
    expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining(`/watch?v=${CC_VIDEO_ID}`), expect.any(Object));
  });

  it('skips live streams and picks the first playable search result', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockJsonResponse({
        contents: {
          twoColumnSearchResultsRenderer: {
            primaryContents: {
              sectionListRenderer: {
                contents: [
                  {
                    itemSectionRenderer: {
                      contents: [
                        {
                          videoRenderer: {
                            videoId: 'live1234567',
                            title: { runs: [{ text: 'Live Stream' }] },
                            badges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_LIVE_NOW', label: 'LIVE' } }],
                          },
                        },
                        {
                          videoRenderer: {
                            videoId: CC_VIDEO_ID,
                            title: { runs: [{ text: 'Big Buck Bunny' }] },
                            ownerText: { runs: [{ text: 'Blender' }] },
                            lengthText: { simpleText: '10:34' },
                            thumbnail: {
                              thumbnails: [{ url: `https://i.ytimg.com/vi/${CC_VIDEO_ID}/hqdefault.jpg`, width: 480 }],
                            },
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      }),
    );

    const result = await searchYouTubeVideo('big buck bunny blender', { fetch: mockFetch });
    expect(result.videoId).toBe(CC_VIDEO_ID);
    expect(result.duration).toBe(634);
    expect(result.author).toBe('Blender');
  });

  it('throws INVALID_INPUT for empty queries', async () => {
    await expect(searchYouTubeVideo('   ')).rejects.toBeInstanceOf(VoidtubeError);
  });
});

describe('searchVideoWithTimeline', () => {
  it('attaches timeline Data URI generated by youtube-timeline', async () => {
    mockedGetTimeline.mockResolvedValueOnce('data:image/webp;base64,ZmFrZQ==');
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockWatchHtmlResponse({
        playabilityStatus: { status: 'OK' },
        videoDetails: {
          videoId: CC_VIDEO_ID,
          title: 'Big Buck Bunny',
          author: 'Blender',
          lengthSeconds: '634',
        },
      }),
    );

    const result = await searchVideoWithTimeline(`https://www.youtube.com/watch?v=${CC_VIDEO_ID}`, {
      fetch: mockFetch,
    });
    expect(result.timeline).toBe('data:image/webp;base64,ZmFrZQ==');
    expect(mockedGetTimeline).toHaveBeenCalledWith(
      CC_VIDEO_ID,
      'high',
      10,
      expect.objectContaining({ format: 'webp', dataUri: true }),
    );
  });

  it('degrades gracefully to timeline: null when storyboard is unavailable', async () => {
    mockedGetTimeline.mockRejectedValueOnce(new YouTubeTimelineError('STORYBOARD_UNAVAILABLE', 'No storyboard'));
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockWatchHtmlResponse({
        playabilityStatus: { status: 'OK' },
        videoDetails: {
          videoId: CC_VIDEO_ID,
          title: 'Short Clip',
          author: 'Blender',
          lengthSeconds: '5',
        },
      }),
    );

    const result = await searchVideoWithTimeline(CC_VIDEO_ID, { fetch: mockFetch });
    expect(result.timeline).toBeNull();
    expect(result.title).toBe('Short Clip');
  });
});
