'use client';

import styles from './ProgressBar.module.css';

interface ProgressBarProps {
  title: string;
  progress: number;
}

export function ProgressBar({ title, progress }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div className={styles.progressbar}>
      <span className={styles.title}>{title}</span>
      <div
        className={styles.progressbarContainer}
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className={styles.progressbarComplete} style={{ width: `${clamped}%` }}>
          <div className={styles.progressbarLiquid} />
        </div>
        <span className={styles.progress}>{clamped}%</span>
      </div>
    </div>
  );
}
