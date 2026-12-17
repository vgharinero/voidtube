import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildFfmpegTrimArgs,
  buildYtDlpArgs,
  cleanupExpiredJobs,
  clearAllDownloadJobs,
  getDownloadJob,
  getExtension,
  getMimeType,
  parseYtDlpProgressLine,
  registerDownloadJob,
} from '@/lib/downloader';

afterEach(async () => {
  await clearAllDownloadJobs();
});

describe('buildYtDlpArgs', () => {
  it('builds safe audio extraction arguments with canonical URL and local trim postprocessor args', () => {
    const args = buildYtDlpArgs({
      videoId: 'https://youtu.be/aqz-KE-bpKQ?si=test',
      format: 'audio',
      outputTemplate: '/tmp/out/output.%(ext)s',
      ffmpegPath: '/usr/bin/ffmpeg',
      nodePath: '/usr/bin/node',
      range: { start: 0, end: 25 },
    });

    expect(args).toContain('--js-runtimes');
    expect(args).toContain('node:/usr/bin/node');
    expect(args).toContain('--audio-format');
    expect(args).toContain('mp3');
    expect(args).toContain('--ffmpeg-location');
    expect(args).toContain('/usr/bin/ffmpeg');
    expect(args).toContain('--postprocessor-args');
    expect(args).toContain('ExtractAudio:-ss 0 -t 25');
    expect(args.slice(-2)).toEqual(['--', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ']);
  });

  it('builds mp4 video arguments and local ffmpeg trim arguments', () => {
    const args = buildYtDlpArgs({
      videoId: 'aqz-KE-bpKQ',
      format: 'video',
      outputTemplate: '/tmp/out/output.%(ext)s',
    });

    expect(args).toContain('--merge-output-format');
    expect(args).toContain('mp4');

    const trimArgs = buildFfmpegTrimArgs('/tmp/in.mp4', '/tmp/out.mp4', { start: 10, end: 35 });
    expect(trimArgs).toContain('-ss');
    expect(trimArgs).toContain('10');
    expect(trimArgs).toContain('-t');
    expect(trimArgs).toContain('25');
    expect(trimArgs).toContain('+faststart');
  });

  it('rejects non-YouTube URLs or flag injection attempts', () => {
    expect(() =>
      buildYtDlpArgs({
        videoId: '--exec rm -rf /',
        format: 'audio',
        outputTemplate: '/tmp/out/output.%(ext)s',
      }),
    ).toThrow();
  });
});

describe('parseYtDlpProgressLine', () => {
  it('parses download percentage lines', () => {
    expect(parseYtDlpProgressLine('[download]  42.6% of   12.34MiB at  2.50MiB/s ETA 00:03')).toEqual({
      stage: 'downloading',
      progress: 42.6,
    });
  });

  it('detects audio extraction and merging post-processing stages', () => {
    expect(parseYtDlpProgressLine('[ExtractAudio] Destination: output.mp3')).toEqual({
      stage: 'processing',
      progress: 100,
    });
    expect(parseYtDlpProgressLine('[Merger] Merging formats into "output.mp4"')).toEqual({
      stage: 'processing',
      progress: 100,
    });
  });

  it('ignores unrelated output lines', () => {
    expect(parseYtDlpProgressLine('[youtube] Extracting URL: https://...')).toBeNull();
  });
});

describe('MIME types and extensions', () => {
  it('returns correct MIME types and extensions', () => {
    expect(getMimeType('audio')).toBe('audio/mpeg');
    expect(getMimeType('video')).toBe('video/mp4');
    expect(getExtension('audio')).toBe('mp3');
    expect(getExtension('video')).toBe('mp4');
  });
});

describe('download job store', () => {
  it('registers, retrieves, and cleans up expired jobs', async () => {
    const dirPath = await fsp.mkdtemp(path.join(os.tmpdir(), 'voidtube-test-'));
    const filePath = path.join(dirPath, 'clip.mp3');
    await fsp.writeFile(filePath, 'fake-mp3');

    const jobId = '11111111-1111-4111-8111-111111111111';
    registerDownloadJob({
      jobId,
      filePath,
      dirPath,
      filename: 'clip.mp3',
      mimeType: 'audio/mpeg',
      size: 8,
      expiresAt: Date.now() + 60_000,
    });

    expect(getDownloadJob(jobId)?.filename).toBe('clip.mp3');
    expect(getDownloadJob('not-a-uuid')).toBeNull();

    await cleanupExpiredJobs(Date.now() + 120_000);
    expect(getDownloadJob(jobId)).toBeNull();
  });
});
