import { VoidtubeError } from '@/types/voidtube';

export interface ParsedTrimRange {
  start: number;
  end: number;
}

/**
 * Formats a duration in seconds as `MM:SS` or `H:MM:SS`.
 */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '00:00';
  }

  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Parses a YouTube duration text label like `"3:33"` or `"1:02:15"` into seconds.
 */
export function parseDurationText(label: string | undefined): number {
  if (!label) return 0;

  const segments = label
    .trim()
    .split(':')
    .map((part) => Number(part));

  if (segments.length < 2 || segments.length > 3 || segments.some((n) => !Number.isInteger(n) || n < 0)) {
    return 0;
  }

  return segments.reduce((acc, part) => acc * 60 + part, 0);
}

/**
 * Produces a safe, cross-platform download filename with the given extension.
 */
export function sanitizeFilename(title: string, extension: 'mp3' | 'mp4'): string {
  const cleaned = title
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120)
    .trim();

  const base = cleaned || 'voidtube-download';
  return `${base}.${extension}`;
}

/**
 * Parses and validates optional `start` / `end` trim query parameters.
 * Correctly handles `start = 0` (unlike truthiness checks).
 */
export function parseTrimRange(
  startParam: string | null | undefined,
  endParam: string | null | undefined,
  maxDuration?: number,
): ParsedTrimRange | null {
  const hasStart = startParam !== null && startParam !== undefined && startParam !== '';
  const hasEnd = endParam !== null && endParam !== undefined && endParam !== '';

  if (!hasStart && !hasEnd) {
    return null;
  }

  if (!hasStart || !hasEnd) {
    throw new VoidtubeError('INVALID_INPUT', 'Both start and end timestamps must be provided when trimming.', 400);
  }

  const start = Number(startParam);
  const end = Number(endParam);

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    throw new VoidtubeError('INVALID_INPUT', 'Trim start and end values must be finite numbers.', 400);
  }

  if (start < 0 || end <= 0) {
    throw new VoidtubeError('INVALID_INPUT', 'Trim timestamps must be non-negative.', 400);
  }

  if (start >= end) {
    throw new VoidtubeError('INVALID_INPUT', 'Trim start time must be less than end time.', 400);
  }

  const clampedEnd =
    maxDuration !== undefined && Number.isFinite(maxDuration) && maxDuration > 0 ? Math.min(end, maxDuration) : end;

  if (start >= clampedEnd) {
    throw new VoidtubeError('INVALID_INPUT', 'Trim start time exceeds the video duration.', 400);
  }

  // Full video selected — no trimming needed.
  if (maxDuration !== undefined && start === 0 && clampedEnd >= maxDuration) {
    return null;
  }

  return {
    start: Math.floor(start),
    end: Math.ceil(clampedEnd),
  };
}
