'use client';

import { useEffect, useRef } from 'react';
import { formatTimestamp } from '@/lib/format';
import { TrimRange } from '@/types/voidtube';
import styles from './VideoPlayer.module.css';

const STORYBOARD_FRAME_COUNT = 10;

export interface ScrubPreviewState {
  thumb: 'start' | 'end';
  seconds: number;
}

interface VideoPlayerProps {
  videoId: string;
  title: string;
  author: string;
  duration: number;
  thumbnail: string;
  timelineImage: string | null;
  videoURL: string;
  range: TrimRange;
  embedActive: boolean;
  embedPlaybackKey: number;
  onActivateEmbed: () => void;
  scrubPreview: ScrubPreviewState | null;
  seekTarget: number | null;
}

export function VideoPlayer({
  videoId,
  title,
  author,
  duration,
  thumbnail,
  timelineImage,
  videoURL,
  range,
  embedActive,
  embedPlaybackKey,
  onActivateEmbed,
  scrubPreview,
  seekTarget,
}: VideoPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Seek the active YouTube player when the user finishes adjusting a trim handle.
  useEffect(() => {
    if (seekTarget === null || !embedActive || !iframeRef.current?.contentWindow) {
      return;
    }

    iframeRef.current.contentWindow.postMessage(
      JSON.stringify({
        event: 'command',
        func: 'seekTo',
        args: [seekTarget, true],
      }),
      'https://www.youtube-nocookie.com',
    );
  }, [embedActive, seekTarget]);

  const safeDuration = Math.max(1, duration);
  const startSec = Math.floor(range[0]);
  const endSec = Math.ceil(range[1]);
  const isTrimmed = range[0] > 0 || range[1] < duration;

  const embedParams = new URLSearchParams({
    enablejsapi: '1',
    rel: '0',
    modestbranding: '1',
    autoplay: '1',
    start: String(startSec),
  });
  if (isTrimmed && endSec > startSec) {
    embedParams.set('end', String(endSec));
  }

  const embedSrc = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${embedParams.toString()}`;

  const scrubFrameIndex =
    scrubPreview !== null
      ? Math.min(
          STORYBOARD_FRAME_COUNT - 1,
          Math.max(0, Math.round((scrubPreview.seconds / safeDuration) * (STORYBOARD_FRAME_COUNT - 1))),
        )
      : 0;
  const scrubBgPositionX = STORYBOARD_FRAME_COUNT > 1 ? (scrubFrameIndex / (STORYBOARD_FRAME_COUNT - 1)) * 100 : 0;

  return (
    <div className={styles.wrapper}>
      <div className={styles.frame}>
        {embedActive ? (
          <iframe
            key={embedPlaybackKey}
            ref={iframeRef}
            className={styles.iframe}
            src={embedSrc}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div className={styles.posterContainer}>
            <img src={thumbnail} alt={title} className={styles.poster} />
            <div className={styles.posterOverlay}>
              <button
                type="button"
                className={styles.playButton}
                onClick={onActivateEmbed}
                aria-label={isTrimmed ? `Preview selected clip of ${title}` : `Preview ${title}`}
              >
                {isTrimmed ? '▶ Preview clip' : '▶ Preview'}
              </button>
              <a
                href={videoURL}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.externalLink}
                aria-label={`Open ${title} on YouTube`}
              >
                Open on YouTube ↗
              </a>
            </div>
            <span className={styles.durationBadge}>{formatTimestamp(duration)}</span>
          </div>
        )}

        {scrubPreview !== null && (
          <div className={styles.scrubOverlay} aria-live="polite" data-testid="scrub-preview">
            {timelineImage ? (
              <div
                className={styles.scrubFrame}
                style={{
                  backgroundImage: `url("${timelineImage}")`,
                  backgroundSize: `${STORYBOARD_FRAME_COUNT * 100}% 100%`,
                  backgroundPosition: `${scrubBgPositionX}% 0%`,
                }}
              />
            ) : (
              <img src={thumbnail} alt="" className={styles.scrubFallback} />
            )}
            <span className={styles.scrubBadge}>
              {scrubPreview.thumb === 'start' ? 'Start' : 'End'} · {formatTimestamp(scrubPreview.seconds)}
            </span>
          </div>
        )}
      </div>

      <div className={styles.meta}>
        <a href={videoURL} target="_blank" rel="noopener noreferrer" className={styles.title} title={title}>
          {title}
        </a>
        <div className={styles.metaSubrow}>
          {author && <span className={styles.author}>{author}</span>}
          <a href={videoURL} target="_blank" rel="noopener noreferrer" className={styles.youtubeLink}>
            YouTube ↗
          </a>
        </div>
      </div>
    </div>
  );
}
