import { extractVideoId, getTimeline, YouTubeTimelineError } from 'youtube-timeline';
import { parseDurationText } from '@/lib/format';
import { VideoSearchResult, VoidtubeError } from '@/types/voidtube';

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  Cookie: 'CONSENT=PENDING+987; SOCS=CAESHAgBEhJnd3NfMjAyMzA4MTAtMF9SQzIaAmVuIAEaBgiAo_CmBg',
};

const INNERTUBE_CLIENT = {
  clientName: 'WEB',
  clientVersion: '2.20250101.00.00',
  hl: 'en',
  gl: 'US',
};

export interface YouTubeVideoMetadata {
  videoId: string;
  title: string;
  author: string;
  duration: number;
  videoURL: string;
  thumbnail: string;
}

export interface YouTubeRequestOptions {
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

interface TextRuns {
  simpleText?: string;
  runs?: Array<{ text?: string }>;
}

interface ThumbnailItem {
  url?: string;
  width?: number;
  height?: number;
}

interface VideoRenderer {
  videoId?: string;
  title?: TextRuns;
  ownerText?: TextRuns;
  longBylineText?: TextRuns;
  lengthText?: TextRuns;
  thumbnail?: { thumbnails?: ThumbnailItem[] };
  badges?: Array<{ metadataBadgeRenderer?: { style?: string; label?: string } }>;
}

interface InnertubePlayerResponse {
  playabilityStatus?: {
    status?: string;
    reason?: string;
  };
  videoDetails?: {
    videoId?: string;
    title?: string;
    author?: string;
    lengthSeconds?: string;
    isLiveContent?: boolean;
    thumbnail?: { thumbnails?: ThumbnailItem[] };
  };
}

function readText(field: TextRuns | undefined): string {
  if (!field) return '';
  if (typeof field.simpleText === 'string') return field.simpleText;
  if (Array.isArray(field.runs)) {
    return field.runs.map((run) => run.text ?? '').join('');
  }
  return '';
}

function pickBestThumbnail(thumbnails: ThumbnailItem[] | undefined, videoId: string): string {
  if (Array.isArray(thumbnails) && thumbnails.length > 0) {
    const sorted = [...thumbnails]
      .filter((item): item is Required<Pick<ThumbnailItem, 'url'>> & ThumbnailItem => Boolean(item.url))
      .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
    if (sorted[0]?.url) {
      return sorted[0].url;
    }
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function collectVideoRenderers(node: unknown, results: VideoRenderer[] = []): VideoRenderer[] {
  if (!node || typeof node !== 'object') {
    return results;
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      collectVideoRenderers(item, results);
    }
    return results;
  }

  const record = node as Record<string, unknown>;
  if (record.videoRenderer && typeof record.videoRenderer === 'object') {
    results.push(record.videoRenderer as VideoRenderer);
  }

  for (const value of Object.values(record)) {
    if (value && typeof value === 'object') {
      collectVideoRenderers(value, results);
    }
  }

  return results;
}

function isLiveRenderer(renderer: VideoRenderer): boolean {
  const duration = parseDurationText(readText(renderer.lengthText));
  if (duration <= 0) return true;

  const badges = renderer.badges ?? [];
  return badges.some((badge) => {
    const style = badge.metadataBadgeRenderer?.style ?? '';
    const label = badge.metadataBadgeRenderer?.label ?? '';
    return style.includes('LIVE') || label.toUpperCase() === 'LIVE';
  });
}

function tryExtractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/\s/.test(trimmed)) {
    return null;
  }

  try {
    return extractVideoId(trimmed);
  } catch {
    return null;
  }
}

/**
 * Extracts a balanced JSON object literal starting immediately after a marker in watch-page HTML.
 */
export function extractPlayerResponseFromHtml(html: string): InnertubePlayerResponse | null {
  const markerMatch = html.match(/(?:var\s+)?ytInitialPlayerResponse\s*=\s*\{/);
  if (!markerMatch || markerMatch.index === undefined) {
    return null;
  }

  const startIndex = html.indexOf('{', markerMatch.index);
  if (startIndex === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < html.length; i++) {
    const char = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) {
        const jsonSlice = html.slice(startIndex, i + 1);
        try {
          return JSON.parse(jsonSlice) as InnertubePlayerResponse;
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

function parsePlayerResponse(data: InnertubePlayerResponse): YouTubeVideoMetadata {
  const status = data.playabilityStatus?.status;
  if (status && status !== 'OK') {
    throw new VoidtubeError('VIDEO_UNAVAILABLE', data.playabilityStatus?.reason || 'This video is unavailable.', 404);
  }

  const details = data.videoDetails;
  if (!details?.videoId) {
    throw new VoidtubeError('NOT_FOUND', 'Video not found.', 404);
  }

  const duration = Number(details.lengthSeconds ?? 0);
  if (details.isLiveContent && duration <= 0) {
    throw new VoidtubeError('LIVE_VIDEO_UNSUPPORTED', 'Live streams cannot be trimmed or downloaded.', 422);
  }

  if (!Number.isFinite(duration) || duration <= 0) {
    throw new VoidtubeError('VIDEO_UNAVAILABLE', 'This video does not have a valid duration.', 422);
  }

  return {
    videoId: details.videoId,
    title: details.title || 'Untitled YouTube Video',
    author: details.author || '',
    duration,
    videoURL: `https://www.youtube.com/watch?v=${details.videoId}`,
    thumbnail: pickBestThumbnail(details.thumbnail?.thumbnails, details.videoId),
  };
}

/**
 * Fetches metadata for a specific YouTube video ID.
 * Reads `ytInitialPlayerResponse` from the watch page first (resilient to Innertube
 * client version drift) and falls back to YouTube's Innertube player endpoint.
 */
export async function fetchVideoMetadata(
  videoId: string,
  options?: YouTubeRequestOptions,
): Promise<YouTubeVideoMetadata> {
  const fetchFn = options?.fetch ?? globalThis.fetch;

  let watchResponse: Response;
  try {
    watchResponse = await fetchFn(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
      headers: BROWSER_HEADERS,
      signal: options?.signal,
    });
  } catch (error) {
    throw new VoidtubeError('UPSTREAM_ERROR', 'Failed to reach YouTube. Please try again.', 502, { cause: error });
  }

  if (watchResponse.ok) {
    const html = await watchResponse.text();
    const fromHtml = extractPlayerResponseFromHtml(html);
    if (fromHtml) {
      return parsePlayerResponse(fromHtml);
    }
  }

  // Fallback to Innertube player endpoint if watch page HTML didn't contain embedded player JSON.
  let apiResponse: Response;
  try {
    apiResponse = await fetchFn('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_HEADERS['User-Agent']!,
        'Accept-Language': BROWSER_HEADERS['Accept-Language']!,
      },
      body: JSON.stringify({
        context: { client: INNERTUBE_CLIENT },
        videoId,
      }),
      signal: options?.signal,
    });
  } catch (error) {
    throw new VoidtubeError('UPSTREAM_ERROR', 'Failed to reach YouTube. Please try again.', 502, { cause: error });
  }

  if (!apiResponse.ok) {
    throw new VoidtubeError('UPSTREAM_ERROR', `YouTube returned HTTP ${apiResponse.status}.`, 502);
  }

  const data = (await apiResponse.json()) as InnertubePlayerResponse;
  return parsePlayerResponse(data);
}

/**
 * Resolves a YouTube URL, video ID, or free-text search query into the top playable VOD video.
 */
export async function searchYouTubeVideo(term: string, options?: YouTubeRequestOptions): Promise<YouTubeVideoMetadata> {
  const trimmed = term.trim();
  if (!trimmed) {
    throw new VoidtubeError('INVALID_INPUT', 'Please provide a search query or YouTube URL.', 400);
  }

  const directId = tryExtractVideoId(trimmed);
  if (directId) {
    return fetchVideoMetadata(directId, options);
  }

  const fetchFn = options?.fetch ?? globalThis.fetch;

  let response: Response;
  try {
    response = await fetchFn('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_HEADERS['User-Agent']!,
        'Accept-Language': BROWSER_HEADERS['Accept-Language']!,
      },
      body: JSON.stringify({
        context: { client: INNERTUBE_CLIENT },
        query: trimmed,
      }),
      signal: options?.signal,
    });
  } catch (error) {
    throw new VoidtubeError('UPSTREAM_ERROR', 'Failed to search YouTube. Please try again.', 502, { cause: error });
  }

  if (!response.ok) {
    throw new VoidtubeError('UPSTREAM_ERROR', `YouTube search returned HTTP ${response.status}.`, 502);
  }

  const payload: unknown = await response.json();
  const candidates = collectVideoRenderers(payload);

  const playable = candidates.find((candidate) => Boolean(candidate.videoId) && !isLiveRenderer(candidate));
  if (!playable?.videoId) {
    throw new VoidtubeError('NOT_FOUND', 'No downloadable video found for that query.', 404);
  }

  const duration = parseDurationText(readText(playable.lengthText));

  return {
    videoId: playable.videoId,
    title: readText(playable.title) || 'Untitled YouTube Video',
    author: readText(playable.ownerText) || readText(playable.longBylineText),
    duration,
    videoURL: `https://www.youtube.com/watch?v=${playable.videoId}`,
    thumbnail: pickBestThumbnail(playable.thumbnail?.thumbnails, playable.videoId),
  };
}

/**
 * Searches for a YouTube video (or resolves a direct URL) and generates its
 * horizontal storyboard timeline image using `youtube-timeline`.
 */
export async function searchVideoWithTimeline(
  term: string,
  options?: YouTubeRequestOptions & { timelineFrames?: number },
): Promise<VideoSearchResult> {
  const video = await searchYouTubeVideo(term, options);
  const frameCount = options?.timelineFrames ?? 10;

  let timeline: string | null = null;
  try {
    const generated = await getTimeline(video.videoId, 'high', frameCount, {
      format: 'webp',
      imageQuality: 82,
      dataUri: true,
      fetch: options?.fetch,
      signal: options?.signal,
    });
    timeline = generated ?? null;
  } catch (error) {
    // Gracefully degrade when a clip has no storyboard (e.g., very short videos).
    if (!(error instanceof YouTubeTimelineError) || error.code !== 'STORYBOARD_UNAVAILABLE') {
      timeline = null;
    }
  }

  return {
    ...video,
    timeline,
  };
}
