'use client';

import { useEffect, useRef, useState } from 'react';
import { Loading } from '@/components/loading/Loading';
import { RangeSlider } from '@/components/range-slider/RangeSlider';
import { Timeline } from '@/components/timeline/Timeline';
import { ScrubPreviewState, VideoPlayer } from '@/components/video-player/VideoPlayer';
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
  const [embedActive, setEmbedActive] = useState(false);
  const [embedPlaybackKey, setEmbedPlaybackKey] = useState(0);
  const [scrubPreview, setScrubPreview] = useState<ScrubPreviewState | null>(null);
  const [seekTarget, setSeekTarget] = useState<number | null>(null);
  const isPointerScrubbingRef = useRef(false);
  const scrubHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scrubHideTimerRef.current) {
        clearTimeout(scrubHideTimerRef.current);
      }
    };
  }, []);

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

  const clearScrubHideTimer = () => {
    if (scrubHideTimerRef.current) {
      clearTimeout(scrubHideTimerRef.current);
      scrubHideTimerRef.current = null;
    }
  };

  const handleScrubStart = (thumb: 'start' | 'end', seconds: number) => {
    clearScrubHideTimer();
    isPointerScrubbingRef.current = true;
    setScrubPreview({ thumb, seconds });
  };

  const handleSliderChange = (nextRange: TrimRange, activeThumb: 'start' | 'end') => {
    onRangeChange(nextRange);
    const activeSeconds = activeThumb === 'start' ? nextRange[0] : nextRange[1];
    setScrubPreview({ thumb: activeThumb, seconds: activeSeconds });

    // For keyboard adjustments (not pointer drag), auto-hide the scrub preview shortly after input stops.
    if (!isPointerScrubbingRef.current) {
      setSeekTarget(activeSeconds);
      clearScrubHideTimer();
      scrubHideTimerRef.current = setTimeout(() => {
        setScrubPreview(null);
      }, 900);
    }
  };

  const handleScrubEnd = (_thumb: 'start' | 'end', seconds: number) => {
    isPointerScrubbingRef.current = false;
    setSeekTarget(seconds);
    clearScrubHideTimer();
    scrubHideTimerRef.current = setTimeout(() => {
      setScrubPreview(null);
    }, 250);
  };

  const handlePreviewClip = () => {
    clearScrubHideTimer();
    setScrubPreview(null);
    setEmbedActive(true);
    setEmbedPlaybackKey((prev) => prev + 1);
  };

  const handleResetTrim = () => {
    clearScrubHideTimer();
    setScrubPreview(null);
    onRangeChange([0, video.duration]);
    setSeekTarget(0);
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
        timelineImage={video.timeline}
        videoURL={video.videoURL}
        range={range}
        embedActive={embedActive}
        embedPlaybackKey={embedPlaybackKey}
        onActivateEmbed={handlePreviewClip}
        scrubPreview={scrubPreview}
        seekTarget={seekTarget}
      />

      <div className={styles.timelineSection}>
        <div className={styles.timelineTrack}>
          <Timeline
            timelineImage={video.timeline}
            fallbackThumbnail={video.thumbnail}
            startPercent={startPercent}
            endPercent={endPercent}
          />
          <RangeSlider
            duration={video.duration}
            value={range}
            onChange={handleSliderChange}
            onScrubStart={handleScrubStart}
            onScrubEnd={handleScrubEnd}
          />
        </div>

        <div className={styles.rangeSummary}>
          <div className={styles.rangeTimes}>
            <span className={styles.timeInterval}>
              {formatTimestamp(range[0])} – {formatTimestamp(range[1])}
            </span>
            <span className={styles.selectionDuration}>
              {isTrimmed ? `Clip: ${formatTimestamp(range[1] - range[0])}` : 'Full video'}
            </span>
          </div>

          <div className={styles.rangeActions}>
            <button type="button" className={styles.actionLink} onClick={handlePreviewClip}>
              {isTrimmed ? '▶ Preview clip' : '▶ Preview'}
            </button>
            {isTrimmed && (
              <button type="button" className={styles.resetButton} onClick={handleResetTrim}>
                ↺ Reset trim
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
