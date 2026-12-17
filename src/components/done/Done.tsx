'use client';

import { CheckIcon } from '@/components/icons/CheckIcon';
import { ProgressBar } from '@/components/progress-bar/ProgressBar';
import styles from './Done.module.css';

export interface DownloadProgressState {
  downloading: number | null;
  processing: number | null;
}

interface DoneProps {
  downloading: boolean;
  progress: DownloadProgressState;
  filename: string | null;
  error: string | null;
  onCancel: () => void;
  onBackToEditor: () => void;
}

export function Done({ downloading, progress, filename, error, onCancel, onBackToEditor }: DoneProps) {
  return (
    <div className="main-content">
      {error ? (
        <div className={styles.done}>
          <p className={styles.errorText}>{error}</p>
          <button type="button" className={styles.secondaryButton} onClick={onBackToEditor}>
            Back to editor
          </button>
        </div>
      ) : downloading ? (
        <div className={styles.progressGroup}>
          {progress.downloading !== null && <ProgressBar title="Downloading media" progress={progress.downloading} />}
          {progress.processing !== null && <ProgressBar title="Processing & trimming" progress={progress.processing} />}
          <button type="button" className={styles.secondaryButton} onClick={onCancel}>
            Cancel download
          </button>
        </div>
      ) : (
        <div className={styles.done}>
          <CheckIcon />
          <div className={styles.doneText}>
            <p className={styles.doneHeadline}>Your file is ready and downloading</p>
            {filename && <p className={styles.filename}>{filename}</p>}
          </div>
          <button type="button" className={styles.secondaryButton} onClick={onBackToEditor}>
            Back to editor
          </button>
        </div>
      )}
    </div>
  );
}
