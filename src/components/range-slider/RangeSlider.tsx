'use client';

import { KeyboardEvent, PointerEvent, useCallback, useRef, useState } from 'react';
import { formatTimestamp } from '@/lib/format';
import { TrimRange } from '@/types/voidtube';
import styles from './RangeSlider.module.css';

interface RangeSliderProps {
  duration: number;
  value: TrimRange;
  onChange: (nextRange: TrimRange, activeThumb: 'start' | 'end') => void;
  onScrubStart?: (thumb: 'start' | 'end', seconds: number) => void;
  onScrubEnd?: (thumb: 'start' | 'end', seconds: number) => void;
}

type ActiveThumb = 'start' | 'end' | null;

export function RangeSlider({ duration, value, onChange, onScrubStart, onScrubEnd }: RangeSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeThumb, setActiveThumb] = useState<ActiveThumb>(null);

  const safeDuration = Math.max(1, duration);
  const minDistance = Math.max(1, Math.min(5, Math.floor(safeDuration / 4)));

  const startPercent = (value[0] / safeDuration) * 100;
  const endPercent = (value[1] / safeDuration) * 100;

  const clientXToSeconds = useCallback(
    (clientX: number): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;

      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Math.round(ratio * safeDuration);
    },
    [safeDuration],
  );

  const updateThumb = useCallback(
    (thumb: 'start' | 'end', nextSeconds: number): number => {
      if (thumb === 'start') {
        const clamped = Math.max(0, Math.min(nextSeconds, value[1] - minDistance));
        if (clamped !== value[0]) {
          onChange([clamped, value[1]], 'start');
        }
        return clamped;
      }

      const clamped = Math.min(safeDuration, Math.max(nextSeconds, value[0] + minDistance));
      if (clamped !== value[1]) {
        onChange([value[0], clamped], 'end');
      }
      return clamped;
    },
    [minDistance, onChange, safeDuration, value],
  );

  const handlePointerDown = (thumb: 'start' | 'end') => (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveThumb(thumb);
    const nextSeconds = updateThumb(thumb, clientXToSeconds(event.clientX));
    onScrubStart?.(thumb, nextSeconds);
  };

  const handlePointerMove = (thumb: 'start' | 'end') => (event: PointerEvent<HTMLButtonElement>) => {
    if (activeThumb !== thumb) return;
    updateThumb(thumb, clientXToSeconds(event.clientX));
  };

  const handlePointerUp = (thumb: 'start' | 'end') => () => {
    if (activeThumb !== thumb) return;
    setActiveThumb(null);
    onScrubEnd?.(thumb, thumb === 'start' ? value[0] : value[1]);
  };

  const handleKeyDown = (thumb: 'start' | 'end') => (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 10 : 1;
    const current = thumb === 'start' ? value[0] : value[1];

    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        event.preventDefault();
        updateThumb(thumb, current - step);
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        event.preventDefault();
        updateThumb(thumb, current + step);
        break;
      case 'Home':
        event.preventDefault();
        updateThumb(thumb, 0);
        break;
      case 'End':
        event.preventDefault();
        updateThumb(thumb, safeDuration);
        break;
    }
  };

  return (
    <div ref={trackRef} className={styles.sliderOverlay}>
      <div
        className={styles.selectionFrame}
        style={{
          left: `${startPercent}%`,
          width: `${Math.max(0, endPercent - startPercent)}%`,
        }}
      />

      <button
        type="button"
        role="slider"
        aria-label="Trim start time"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, value[1] - minDistance)}
        aria-valuenow={value[0]}
        aria-valuetext={formatTimestamp(value[0])}
        className={`${styles.thumb} ${styles.thumbStart} ${activeThumb === 'start' ? styles.thumbActive : ''}`}
        style={{ left: `${startPercent}%` }}
        onPointerDown={handlePointerDown('start')}
        onPointerMove={handlePointerMove('start')}
        onPointerUp={handlePointerUp('start')}
        onPointerCancel={handlePointerUp('start')}
        onKeyDown={handleKeyDown('start')}
      >
        <span className={styles.tooltip}>{formatTimestamp(value[0])}</span>
      </button>

      <button
        type="button"
        role="slider"
        aria-label="Trim end time"
        aria-valuemin={Math.min(safeDuration, value[0] + minDistance)}
        aria-valuemax={safeDuration}
        aria-valuenow={value[1]}
        aria-valuetext={formatTimestamp(value[1])}
        className={`${styles.thumb} ${styles.thumbEnd} ${activeThumb === 'end' ? styles.thumbActive : ''}`}
        style={{ left: `${endPercent}%` }}
        onPointerDown={handlePointerDown('end')}
        onPointerMove={handlePointerMove('end')}
        onPointerUp={handlePointerUp('end')}
        onPointerCancel={handlePointerUp('end')}
        onKeyDown={handleKeyDown('end')}
      >
        <span className={styles.tooltip}>{formatTimestamp(value[1])}</span>
      </button>
    </div>
  );
}
