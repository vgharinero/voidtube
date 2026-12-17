export type DownloadFormat = 'audio' | 'video';

export type TrimRange = [number, number];

export interface VideoSearchResult {
  videoId: string;
  title: string;
  author: string;
  duration: number;
  videoURL: string;
  thumbnail: string;
  timeline: string | null;
}

export type DownloadProgressEvent =
  | {
      type: 'progress';
      stage: 'downloading' | 'processing';
      progress: number;
    }
  | {
      type: 'ready';
      jobId: string;
      filename: string;
      mimeType: string;
      size: number;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    };

export type VoidtubeErrorCode =
  | 'INVALID_INPUT'
  | 'NOT_FOUND'
  | 'VIDEO_UNAVAILABLE'
  | 'LIVE_VIDEO_UNSUPPORTED'
  | 'DURATION_LIMIT_EXCEEDED'
  | 'UPSTREAM_ERROR'
  | 'DOWNLOAD_FAILED'
  | 'DEMO_MODE_DISABLED'
  | 'BINARY_MISSING'
  | 'JOB_NOT_FOUND';

export class VoidtubeError extends Error {
  public readonly code: VoidtubeErrorCode;
  public readonly statusCode: number;

  constructor(code: VoidtubeErrorCode, message: string, statusCode = 500, options?: ErrorOptions) {
    super(message, options);
    this.name = 'VoidtubeError';
    this.code = code;
    this.statusCode = statusCode;
  }
}
