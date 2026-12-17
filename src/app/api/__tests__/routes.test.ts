import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as healthGet } from '@/app/api/health/route';
import { GET as searchGet } from '@/app/api/search/route';
import { POST as downloadPost } from '@/app/api/download/route';
import { GET as downloadFileGet } from '@/app/api/download/[jobId]/route';
import { clearAllDownloadJobs, registerDownloadJob } from '@/lib/downloader';
import { VoidtubeError } from '@/types/voidtube';

vi.mock('@/lib/youtube', () => ({
  searchVideoWithTimeline: vi.fn(),
}));

vi.mock('@/lib/downloader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/downloader')>();
  return {
    ...actual,
    runDownloadJob: vi.fn(),
  };
});

import { runDownloadJob } from '@/lib/downloader';
import { searchVideoWithTimeline } from '@/lib/youtube';

const mockedSearch = vi.mocked(searchVideoWithTimeline);
const mockedRunDownload = vi.mocked(runDownloadJob);

afterEach(async () => {
  delete process.env.DEMO_MODE;
  delete process.env.NEXT_PUBLIC_DEMO_MODE;
  vi.clearAllMocks();
  await clearAllDownloadJobs();
});

describe('API route handlers', () => {
  it('GET /api/health returns 200 ok', async () => {
    const response = healthGet();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('GET /api/search validates missing query term', async () => {
    const req = new NextRequest('http://localhost:3000/api/search');
    const response = await searchGet(req);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('GET /api/search returns video result with timeline', async () => {
    mockedSearch.mockResolvedValueOnce({
      videoId: 'aqz-KE-bpKQ',
      title: 'Big Buck Bunny 60fps 4K - Official Blender Open Movie',
      author: 'Blender',
      duration: 634,
      videoURL: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      thumbnail: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
      timeline: 'data:image/webp;base64,AAAA',
    });

    const req = new NextRequest('http://localhost:3000/api/search?term=big+buck+bunny');
    const response = await searchGet(req);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      videoId: 'aqz-KE-bpKQ',
      timeline: 'data:image/webp;base64,AAAA',
    });
  });

  it('GET /api/search maps VoidtubeError status codes', async () => {
    mockedSearch.mockRejectedValueOnce(new VoidtubeError('NOT_FOUND', 'No video found', 404));
    const req = new NextRequest('http://localhost:3000/api/search?term=nope');
    const response = await searchGet(req);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: 'NOT_FOUND', error: 'No video found' });
  });

  it('POST /api/download validates invalid format and URL', async () => {
    const badUrlReq = new NextRequest('http://localhost:3000/api/download', {
      method: 'POST',
      body: JSON.stringify({ url: 'https://example.com/evil', format: 'audio' }),
    });
    expect((await downloadPost(badUrlReq)).status).toBe(400);

    const badFormatReq = new NextRequest('http://localhost:3000/api/download', {
      method: 'POST',
      body: JSON.stringify({ url: 'https://youtu.be/aqz-KE-bpKQ', format: 'wav' }),
    });
    expect((await downloadPost(badFormatReq)).status).toBe(400);
  });

  it('blocks download endpoints with 403 when DEMO_MODE is enabled', async () => {
    process.env.DEMO_MODE = 'true';

    const postReq = new NextRequest('http://localhost:3000/api/download', {
      method: 'POST',
      body: JSON.stringify({ url: 'https://youtu.be/aqz-KE-bpKQ', format: 'audio' }),
    });
    const postRes = await downloadPost(postReq);
    expect(postRes.status).toBe(403);
    expect(await postRes.json()).toMatchObject({ code: 'DEMO_MODE_DISABLED' });

    const getReq = new NextRequest('http://localhost:3000/api/download/44444444-4444-4444-8444-444444444444');
    const getRes = await downloadFileGet(getReq, {
      params: Promise.resolve({ jobId: '44444444-4444-4444-8444-444444444444' }),
    });
    expect(getRes.status).toBe(403);
  });

  it('POST /api/download streams NDJSON progress and ready event', async () => {
    mockedRunDownload.mockImplementationOnce(async (options) => {
      options.onProgress?.({ stage: 'downloading', progress: 50 });
      options.onProgress?.({ stage: 'processing', progress: 100 });
      return {
        jobId: '22222222-2222-4222-8222-222222222222',
        filePath: '/tmp/fake.mp3',
        dirPath: '/tmp',
        filename: 'Big Buck Bunny.mp3',
        mimeType: 'audio/mpeg',
        size: 1024,
        expiresAt: Date.now() + 60_000,
      };
    });

    const req = new NextRequest('http://localhost:3000/api/download', {
      method: 'POST',
      body: JSON.stringify({
        url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        title: 'Big Buck Bunny',
        format: 'audio',
        start: 0,
        end: 30,
        duration: 634,
      }),
    });

    const response = await downloadPost(req);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/x-ndjson');

    const lines = (await response.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));

    expect(lines).toEqual([
      { type: 'progress', stage: 'downloading', progress: 0 },
      { type: 'progress', stage: 'downloading', progress: 50 },
      { type: 'progress', stage: 'processing', progress: 100 },
      {
        type: 'ready',
        jobId: '22222222-2222-4222-8222-222222222222',
        filename: 'Big Buck Bunny.mp3',
        mimeType: 'audio/mpeg',
        size: 1024,
      },
    ]);
  });

  it('GET /api/download/[jobId] serves the file with attachment headers', async () => {
    const dirPath = await fsp.mkdtemp(path.join(os.tmpdir(), 'voidtube-route-'));
    const filePath = path.join(dirPath, 'clip.mp4');
    await fsp.writeFile(filePath, 'mp4-bytes');

    const jobId = '33333333-3333-4333-8333-333333333333';
    registerDownloadJob({
      jobId,
      filePath,
      dirPath,
      filename: 'My Clip.mp4',
      mimeType: 'video/mp4',
      size: 9,
      expiresAt: Date.now() + 60_000,
    });

    const req = new NextRequest(`http://localhost:3000/api/download/${jobId}`);
    const response = await downloadFileGet(req, { params: Promise.resolve({ jobId }) });

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('video/mp4');
    expect(response.headers.get('Content-Disposition')).toContain('attachment; filename="My Clip.mp4"');
    expect(await response.text()).toBe('mp4-bytes');
  });

  it('GET /api/download/[jobId] returns 404 for unknown jobs', async () => {
    const req = new NextRequest('http://localhost:3000/api/download/44444444-4444-4444-8444-444444444444');
    const response = await downloadFileGet(req, {
      params: Promise.resolve({ jobId: '44444444-4444-4444-8444-444444444444' }),
    });
    expect(response.status).toBe(404);
  });
});
