import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { extractVideoId } from 'youtube-timeline';
import { ParsedTrimRange, sanitizeFilename } from '@/lib/format';
import { DownloadFormat, VoidtubeError } from '@/types/voidtube';

export interface CompletedDownloadJob {
  jobId: string;
  filePath: string;
  dirPath: string;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
}

export interface YtDlpArgsInput {
  videoId: string;
  format: DownloadFormat;
  outputTemplate: string;
  ffmpegPath?: string | null;
  nodePath?: string | null;
  range?: ParsedTrimRange | null;
}

export interface ParsedProgress {
  stage: 'downloading' | 'processing';
  progress: number;
}

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_DURATION_SECONDS = 2 * 60 * 60;
const DOWNLOAD_ROOT = path.join(os.tmpdir(), 'voidtube-downloads');

declare global {
  var __voidtubeJobStore: Map<string, CompletedDownloadJob> | undefined;
}

function getJobMap(): Map<string, CompletedDownloadJob> {
  if (!globalThis.__voidtubeJobStore) {
    globalThis.__voidtubeJobStore = new Map();
  }
  return globalThis.__voidtubeJobStore;
}

export function getDownloadTtlMs(): number {
  const configured = Number(process.env.DOWNLOAD_TTL_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TTL_MS;
}

export function getMaxVideoDurationSeconds(): number {
  const configured = Number(process.env.MAX_VIDEO_DURATION_SECONDS);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MAX_DURATION_SECONDS;
}

export function getMimeType(format: DownloadFormat): string {
  return format === 'video' ? 'video/mp4' : 'audio/mpeg';
}

export function getExtension(format: DownloadFormat): 'mp3' | 'mp4' {
  return format === 'video' ? 'mp4' : 'mp3';
}

/**
 * Resolves the `yt-dlp` binary path from env override, system PATH locations, or `youtube-dl-exec`.
 */
export async function resolveYtDlpPath(): Promise<string> {
  if (process.env.YT_DLP_PATH && fs.existsSync(/*turbopackIgnore: true*/ process.env.YT_DLP_PATH)) {
    return process.env.YT_DLP_PATH;
  }

  for (const candidate of ['/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp']) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate;
    }
  }

  try {
    const mod = await import('youtube-dl-exec');
    const binaryPath =
      (mod as { default?: { binaryPath?: string }; binaryPath?: string }).default?.binaryPath ??
      (mod as { binaryPath?: string }).binaryPath;
    if (typeof binaryPath === 'string' && fs.existsSync(/*turbopackIgnore: true*/ binaryPath)) {
      return binaryPath;
    }

    // Fallback to standard node_modules/youtube-dl-exec/bin/yt-dlp location.
    const fallbackBinary = path.join(
      process.cwd(),
      'node_modules',
      'youtube-dl-exec',
      'bin',
      process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp',
    );
    if (fs.existsSync(/*turbopackIgnore: true*/ fallbackBinary)) {
      return fallbackBinary;
    }
  } catch {
    // Fall through to missing-binary error below.
  }

  throw new VoidtubeError(
    'BINARY_MISSING',
    'yt-dlp binary not found. Install yt-dlp or set the YT_DLP_PATH environment variable.',
    500,
  );
}

/**
 * Resolves the `ffmpeg` binary path from env override, system PATH locations, or `ffmpeg-static`.
 */
export async function resolveFfmpegPath(): Promise<string | null> {
  if (process.env.FFMPEG_PATH && fs.existsSync(/*turbopackIgnore: true*/ process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }

  for (const candidate of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate;
    }
  }

  try {
    const mod = await import('ffmpeg-static');
    const staticPath = (mod as { default?: string | null }).default;
    if (typeof staticPath === 'string' && fs.existsSync(/*turbopackIgnore: true*/ staticPath)) {
      return staticPath;
    }
  } catch {
    // Let yt-dlp try system PATH if ffmpeg-static isn't present.
  }

  return null;
}

/**
 * Constructs safe, injection-free CLI arguments for `yt-dlp`.
 */
export function buildYtDlpArgs(input: YtDlpArgsInput): string[] {
  const canonicalUrl = `https://www.youtube.com/watch?v=${extractVideoId(input.videoId)}`;

  const args: string[] = [
    '--no-playlist',
    '--newline',
    '--progress',
    '--no-warnings',
    '--no-part',
    '-o',
    input.outputTemplate,
  ];

  if (input.nodePath) {
    args.push('--js-runtimes', `node:${input.nodePath}`);
  }

  if (input.ffmpegPath) {
    args.push('--ffmpeg-location', input.ffmpegPath);
  }

  if (input.format === 'audio') {
    args.push('-f', 'bestaudio/best', '-x', '--audio-format', 'mp3', '--audio-quality', '192K');
    if (input.range) {
      const clipDuration = Math.max(1, input.range.end - input.range.start);
      args.push('--postprocessor-args', `ExtractAudio:-ss ${input.range.start} -t ${clipDuration}`);
    }
  } else {
    args.push(
      '-f',
      'bv*[ext=mp4][vcodec^=avc1]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b',
      '--merge-output-format',
      'mp4',
    );
  }

  args.push('--', canonicalUrl);
  return args;
}

/**
 * Constructs safe `ffmpeg` arguments to trim a local MP4 file with faststart metadata.
 */
export function buildFfmpegTrimArgs(inputPath: string, outputPath: string, range: ParsedTrimRange): string[] {
  const clipDuration = Math.max(1, range.end - range.start);
  return [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-progress',
    'pipe:1',
    '-ss',
    String(range.start),
    '-i',
    inputPath,
    '-t',
    String(clipDuration),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    outputPath,
  ];
}

/**
 * Extracts download or post-processing progress from a single `yt-dlp` output line.
 */
export function parseYtDlpProgressLine(line: string): ParsedProgress | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const downloadMatch = trimmed.match(/^\[download\]\s+(\d+(?:\.\d+)?)%/);
  if (downloadMatch?.[1]) {
    const parsed = Number(downloadMatch[1]);
    if (Number.isFinite(parsed)) {
      return {
        stage: 'downloading',
        progress: Math.min(100, Math.max(0, Math.round(parsed * 10) / 10)),
      };
    }
  }

  if (
    trimmed.startsWith('[ExtractAudio]') ||
    trimmed.startsWith('[Merger]') ||
    trimmed.startsWith('[Fixup') ||
    trimmed.startsWith('[ffmpeg]') ||
    trimmed.startsWith('[VideoRemuxer]')
  ) {
    return {
      stage: 'processing',
      progress: 100,
    };
  }

  return null;
}

export async function cleanupExpiredJobs(now = Date.now()): Promise<void> {
  const jobs = getJobMap();
  const removals: Promise<void>[] = [];

  for (const [id, job] of jobs.entries()) {
    if (job.expiresAt <= now) {
      jobs.delete(id);
      removals.push(fsp.rm(job.dirPath, { recursive: true, force: true }).catch(() => undefined));
    }
  }

  await Promise.all(removals);
}

export function getDownloadJob(jobId: string): CompletedDownloadJob | null {
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
    return null;
  }

  const jobs = getJobMap();
  const job = jobs.get(jobId);
  if (!job) return null;

  if (job.expiresAt <= Date.now()) {
    jobs.delete(jobId);
    void fsp.rm(job.dirPath, { recursive: true, force: true }).catch(() => undefined);
    return null;
  }

  return job;
}

export function registerDownloadJob(job: CompletedDownloadJob): void {
  getJobMap().set(job.jobId, job);
}

export async function clearAllDownloadJobs(): Promise<void> {
  const jobs = getJobMap();
  const removals: Promise<void>[] = [];
  for (const job of jobs.values()) {
    removals.push(fsp.rm(job.dirPath, { recursive: true, force: true }).catch(() => undefined));
  }
  jobs.clear();
  await Promise.all(removals);
}

export interface RunDownloadOptions {
  videoId: string;
  title: string;
  format: DownloadFormat;
  range?: ParsedTrimRange | null;
  signal?: AbortSignal;
  onProgress?: (update: ParsedProgress) => void;
}

/**
 * Downloads (and optionally trims) a YouTube video or audio track into a managed temp job.
 */
export async function runDownloadJob(options: RunDownloadOptions): Promise<CompletedDownloadJob> {
  await cleanupExpiredJobs();

  const videoId = extractVideoId(options.videoId);
  const ytDlpPath = await resolveYtDlpPath();
  const ffmpegPath = await resolveFfmpegPath();

  const jobId = crypto.randomUUID();
  const dirPath = path.join(DOWNLOAD_ROOT, jobId);
  await fsp.mkdir(dirPath, { recursive: true });

  const extension = getExtension(options.format);
  const outputTemplate = path.join(dirPath, 'output.%(ext)s');
  const args = buildYtDlpArgs({
    videoId,
    format: options.format,
    outputTemplate,
    ffmpegPath,
    nodePath: process.execPath,
    range: options.range,
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(/*turbopackIgnore: true*/ ytDlpPath, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stderrTail = '';
      let stdoutBuffer = '';
      let stderrBuffer = '';

      const onAbort = () => {
        child.kill('SIGTERM');
        reject(new VoidtubeError('DOWNLOAD_FAILED', 'Download was cancelled.', 499));
      };

      if (options.signal?.aborted) {
        onAbort();
        return;
      }

      options.signal?.addEventListener('abort', onAbort, { once: true });

      const handleChunk = (text: string, isStderr: boolean) => {
        const buffer = (isStderr ? stderrBuffer : stdoutBuffer) + text;
        const lines = buffer.split(/\r?\n/);
        const remainder = lines.pop() ?? '';

        if (isStderr) {
          stderrBuffer = remainder;
        } else {
          stdoutBuffer = remainder;
        }

        for (const line of lines) {
          if (isStderr && line.trim()) {
            stderrTail = `${stderrTail}\n${line.trim()}`.slice(-1000);
          }
          const progress = parseYtDlpProgressLine(line);
          if (progress) {
            options.onProgress?.(progress);
          }
        }
      };

      child.stdout.on('data', (chunk: Buffer) => handleChunk(chunk.toString('utf8'), false));
      child.stderr.on('data', (chunk: Buffer) => handleChunk(chunk.toString('utf8'), true));

      child.on('error', (error) => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(new VoidtubeError('DOWNLOAD_FAILED', `Failed to start yt-dlp: ${error.message}`, 500, { cause: error }));
      });

      child.on('close', (code) => {
        options.signal?.removeEventListener('abort', onAbort);
        if (options.signal?.aborted) {
          return;
        }

        if (code === 0) {
          resolve();
        } else {
          const detail = stderrTail.trim() ? `: ${stderrTail.trim().split('\n').pop()}` : '';
          reject(
            new VoidtubeError('DOWNLOAD_FAILED', `Download failed (exit code ${code ?? 'unknown'})${detail}`, 502),
          );
        }
      });
    });

    const entries = await fsp.readdir(dirPath);
    const preferredFile = entries.find((entry) => entry.endsWith(`.${extension}`)) ?? entries[0];
    if (!preferredFile) {
      throw new VoidtubeError('DOWNLOAD_FAILED', 'Download completed without producing an output file.', 500);
    }

    let filePath = path.join(dirPath, preferredFile);

    // Trim video locally via ffmpeg (avoids static-ffmpeg TLS issues with yt-dlp --download-sections).
    if (options.format === 'video' && options.range) {
      const ffmpegExecutable = ffmpegPath ?? 'ffmpeg';
      const trimmedPath = path.join(dirPath, 'trimmed.mp4');
      const clipDurationUs = Math.max(1, options.range.end - options.range.start) * 1_000_000;
      const trimArgs = buildFfmpegTrimArgs(filePath, trimmedPath, options.range);

      options.onProgress?.({ stage: 'processing', progress: 0 });

      await new Promise<void>((resolve, reject) => {
        const ffmpegChild = spawn(/*turbopackIgnore: true*/ ffmpegExecutable, trimArgs, {
          stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stderrTail = '';
        let stdoutBuffer = '';

        const onAbort = () => {
          ffmpegChild.kill('SIGTERM');
          reject(new VoidtubeError('DOWNLOAD_FAILED', 'Download was cancelled.', 499));
        };

        if (options.signal?.aborted) {
          onAbort();
          return;
        }

        options.signal?.addEventListener('abort', onAbort, { once: true });

        ffmpegChild.stdout.on('data', (chunk: Buffer) => {
          stdoutBuffer += chunk.toString('utf8');
          const lines = stdoutBuffer.split(/\r?\n/);
          stdoutBuffer = lines.pop() ?? '';

          for (const line of lines) {
            if (line.startsWith('out_time_us=')) {
              const outUs = Number(line.slice('out_time_us='.length).trim());
              if (Number.isFinite(outUs) && outUs >= 0) {
                const pct = Math.min(99, Math.round((outUs / clipDurationUs) * 100));
                options.onProgress?.({ stage: 'processing', progress: pct });
              }
            }
          }
        });

        ffmpegChild.stderr.on('data', (chunk: Buffer) => {
          const text = chunk.toString('utf8').trim();
          if (text) stderrTail = `${stderrTail}\n${text}`.slice(-1000);
        });

        ffmpegChild.on('error', (error) => {
          options.signal?.removeEventListener('abort', onAbort);
          reject(
            new VoidtubeError('DOWNLOAD_FAILED', `Failed to start ffmpeg: ${error.message}`, 500, { cause: error }),
          );
        });

        ffmpegChild.on('close', (code) => {
          options.signal?.removeEventListener('abort', onAbort);
          if (options.signal?.aborted) return;

          if (code === 0) {
            options.onProgress?.({ stage: 'processing', progress: 100 });
            resolve();
          } else {
            const detail = stderrTail.trim() ? `: ${stderrTail.trim().split('\n').pop()}` : '';
            reject(
              new VoidtubeError('DOWNLOAD_FAILED', `Trimming failed (exit code ${code ?? 'unknown'})${detail}`, 500),
            );
          }
        });
      });

      await fsp.rm(filePath, { force: true }).catch(() => undefined);
      filePath = trimmedPath;
    }
    const stat = await fsp.stat(filePath);
    if (stat.size <= 0) {
      throw new VoidtubeError('DOWNLOAD_FAILED', 'Generated media file was empty.', 500);
    }

    const job: CompletedDownloadJob = {
      jobId,
      filePath,
      dirPath,
      filename: sanitizeFilename(options.title, extension),
      mimeType: getMimeType(options.format),
      size: stat.size,
      expiresAt: Date.now() + getDownloadTtlMs(),
    };

    registerDownloadJob(job);
    return job;
  } catch (error) {
    await fsp.rm(dirPath, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}
