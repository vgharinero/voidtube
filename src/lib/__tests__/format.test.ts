import { describe, expect, it } from 'vitest';
import { formatTimestamp, parseDurationText, parseTrimRange, sanitizeFilename } from '@/lib/format';
import { VoidtubeError } from '@/types/voidtube';

describe('formatTimestamp', () => {
  it('formats zero and negative values as 00:00', () => {
    expect(formatTimestamp(0)).toBe('00:00');
    expect(formatTimestamp(-12)).toBe('00:00');
    expect(formatTimestamp(Number.NaN)).toBe('00:00');
  });

  it('formats minutes and seconds with leading zeros', () => {
    expect(formatTimestamp(7)).toBe('00:07');
    expect(formatTimestamp(65)).toBe('01:05');
    expect(formatTimestamp(213.9)).toBe('03:33');
  });

  it('formats durations over an hour as H:MM:SS', () => {
    expect(formatTimestamp(3600)).toBe('1:00:00');
    expect(formatTimestamp(3725)).toBe('1:02:05');
  });
});

describe('parseDurationText', () => {
  it('parses MM:SS and H:MM:SS labels', () => {
    expect(parseDurationText('3:33')).toBe(213);
    expect(parseDurationText('12:04')).toBe(724);
    expect(parseDurationText('1:02:15')).toBe(3735);
  });

  it('returns 0 for invalid or missing duration labels', () => {
    expect(parseDurationText(undefined)).toBe(0);
    expect(parseDurationText('LIVE')).toBe(0);
    expect(parseDurationText('10')).toBe(0);
  });
});

describe('sanitizeFilename', () => {
  it('removes filesystem-unsafe characters and appends extension', () => {
    expect(sanitizeFilename('Big Buck Bunny / 60fps: 4K *Open* Movie?', 'mp3')).toBe(
      'Big Buck Bunny 60fps 4K Open Movie.mp3',
    );
  });

  it('falls back to a safe default when title contains only stripped characters', () => {
    expect(sanitizeFilename('///:::*?...', 'mp4')).toBe('voidtube-download.mp4');
  });

  it('truncates excessively long titles safely', () => {
    const filename = sanitizeFilename('a'.repeat(200), 'mp4');
    expect(filename.endsWith('.mp4')).toBe(true);
    expect(filename.length).toBeLessThanOrEqual(124);
  });
});

describe('parseTrimRange', () => {
  it('returns null when neither start nor end is provided', () => {
    expect(parseTrimRange(null, null)).toBeNull();
    expect(parseTrimRange('', '')).toBeNull();
  });

  it('supports trimming starting at 0 seconds', () => {
    expect(parseTrimRange('0', '30', 213)).toEqual({ start: 0, end: 30 });
  });

  it('returns null when the full video is selected', () => {
    expect(parseTrimRange('0', '213', 213)).toBeNull();
  });

  it('clamps end time to maxDuration when slightly over', () => {
    expect(parseTrimRange('10', '300', 213)).toEqual({ start: 10, end: 213 });
  });

  it('throws VoidtubeError on invalid or partial ranges', () => {
    expect(() => parseTrimRange('10', null)).toThrow(VoidtubeError);
    expect(() => parseTrimRange('30', '10')).toThrow(VoidtubeError);
    expect(() => parseTrimRange('-5', '10')).toThrow(VoidtubeError);
    expect(() => parseTrimRange('abc', '10')).toThrow(VoidtubeError);
  });
});
