'use client';

import styles from './Timeline.module.css';

interface TimelineProps {
  timelineImage: string | null;
  fallbackThumbnail: string;
  startPercent: number;
  endPercent: number;
}

export function Timeline({ timelineImage, fallbackThumbnail, startPercent, endPercent }: TimelineProps) {
  const src = timelineImage ?? fallbackThumbnail;
  const clampedStart = Math.max(0, Math.min(100, startPercent));
  const clampedEnd = Math.max(clampedStart, Math.min(100, endPercent));

  return (
    <div className={styles.timelineWrapper} aria-hidden="true">
      <img alt="" src={src} className={`${styles.strip} ${styles.grayscale}`} draggable={false} />
      <img
        alt="Video storyboard timeline"
        src={src}
        className={`${styles.strip} ${styles.selected}`}
        style={{
          clipPath: `inset(0 ${100 - clampedEnd}% 0 ${clampedStart}% round 10px)`,
        }}
        draggable={false}
      />
    </div>
  );
}
