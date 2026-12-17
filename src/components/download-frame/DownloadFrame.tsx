'use client';

import { AudioIcon } from '@/components/icons/AudioIcon';
import { VideoIcon } from '@/components/icons/VideoIcon';
import { DownloadFormat } from '@/types/voidtube';
import styles from './DownloadFrame.module.css';

interface DownloadFrameProps {
  disabled: boolean;
  demoMode?: boolean;
  finished: boolean;
  downloading: boolean;
  readyDownloadUrl: string | null;
  readyFilename: string | null;
  onDownload: (format: DownloadFormat) => void;
  onRetry: () => void;
}

export function DownloadFrame({
  disabled,
  demoMode = false,
  finished,
  downloading,
  readyDownloadUrl,
  readyFilename,
  onDownload,
  onRetry,
}: DownloadFrameProps) {
  return (
    <div className={styles.downloadSection}>
      <div className={styles.downloadFrame}>
        {finished ? (
          !downloading && (
            <div className={styles.downloadTryAgain}>
              <span>Your file is not downloading?</span>
              {readyDownloadUrl ? (
                <a
                  href={readyDownloadUrl}
                  download={readyFilename ?? undefined}
                  className={styles.downloadTryAgainButton}
                >
                  Try again
                </a>
              ) : (
                <button type="button" className={styles.downloadTryAgainButton} onClick={onRetry}>
                  Try again
                </button>
              )}
            </div>
          )
        ) : (
          <>
            <button
              type="button"
              className={styles.downloadButton}
              disabled={disabled || demoMode}
              title={demoMode ? 'Downloads are disabled in demo mode' : undefined}
              onClick={() => onDownload('audio')}
            >
              <AudioIcon color="#ffffff" />
              Download audio (mp3)
            </button>
            <button
              type="button"
              className={styles.downloadButton}
              disabled={disabled || demoMode}
              title={demoMode ? 'Downloads are disabled in demo mode' : undefined}
              onClick={() => onDownload('video')}
            >
              <VideoIcon color="#ffffff" />
              Download video (mp4)
            </button>
          </>
        )}
      </div>

      {demoMode && !finished && (
        <p className={styles.demoNotice} role="note">
          Demo mode ·{' '}
          <a
            href="https://github.com/vgharinero/voidtube#docker"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.demoLink}
          >
            Self-host with Docker to enable downloads ↗
          </a>
        </p>
      )}
    </div>
  );
}
