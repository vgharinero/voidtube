'use client';

import { useState } from 'react';
import { Loading } from '@/components/loading/Loading';
import { RangeSlider } from '@/components/range-slider/RangeSlider';
import { Timeline } from '@/components/timeline/Timeline';
import { VideoPlayer } from '@/components/video-player/VideoPlayer';
import { formatTimestamp } from '@/lib/format';
import { TrimRange, VideoSearchResult } from '@/types/voidtube';
import styles from './PreviewEditor.module.css';

interface PreviewEditorProps {
  video: VideoSearchResult | null;
  range: TrimRange;
  onRangeChange: (nextRange: TrimRange) => void;
  loading: boolean;
}

export function PreviewEditor({ video, range, onRangeChange, loading }: PreviewEditorProps) {
  const [previewTime, setPreviewTime] = useState<number | null>(null);

  if (loading) {
    return (
      <div className="main-content">
        <Loading loading />
      </div>
    );
  }

  if (!video) {
    return null;
  }

  const safeDuration = Math.max(1, video.duration);
  const startPercent = (range[0] / safeDuration) * 100;
  const endPercent = (range[1] / safeDuration) * 100;
  const isTrimmed = range[0] > 0 || range[1] < video.duration;

  const handleSliderChange = (nextRange: TrimRange, activeThumb: 'start' | 'end') => {
    onRangeChange(nextRange);
    setPreviewTime(activeThumb === 'start' ? nextRange[0] : nextRange[1]);
  };

  return (
    <div className="main-content">
      <VideoPlayer
        key={video.videoId}
        videoId={video.videoId}
        title={video.title}
        author={video.author}
        duration={video.duration}
        thumbnail={video.thumbnail}
        videoURL={video.videoURL}
        previewTime={previewTime}
      />

      <div className={styles.timelineSection}>
        <div className={styles.timelineTrack}>
          <Timeline
            timelineImage={video.timeline}
            fallbackThumbnail={video.thumbnail}
            startPercent={startPercent}
            endPercent={endPercent}
          />
          <RangeSlider duration={video.duration} value={range} onChange={handleSliderChange} />
        </div>

        <div className={styles.rangeSummary}>
          <span>
            {formatTimestamp(range[0])} — {formatTimestamp(range[1])}
          </span>
          <span className={styles.selectionDuration}>
            {isTrimmed ? `Clip: ${formatTimestamp(range[1] - range[0])}` : 'Full video'}
          </span>
        </div>
      </div>
    </div>
  );
}
