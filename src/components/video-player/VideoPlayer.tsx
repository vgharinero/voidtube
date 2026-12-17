'use client';

import { useEffect, useRef, useState } from 'react';
import { formatTimestamp } from '@/lib/format';
import styles from './VideoPlayer.module.css';

interface VideoPlayerProps {
  videoId: string;
  title: string;
  author: string;
  duration: number;
  thumbnail: string;
  videoURL: string;
  previewTime: number | null;
}

export function VideoPlayer({ videoId, title, author, duration, thumbnail, videoURL, previewTime }: VideoPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [embedActive, setEmbedActive] = useState(false);

  // Seek the embedded YouTube player when the user scrubs the trim handles.
  useEffect(() => {
    if (previewTime === null || !embedActive || !iframeRef.current?.contentWindow) {
      return;
    }

    iframeRef.current.contentWindow.postMessage(
      JSON.stringify({
        event: 'command',
        func: 'seekTo',
        args: [previewTime, true],
      }),
      'https://www.youtube-nocookie.com',
    );
  }, [embedActive, previewTime]);

  const embedSrc = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
    videoId,
  )}?enablejsapi=1&rel=0&modestbranding=1${previewTime !== null ? `&start=${Math.floor(previewTime)}` : ''}`;

  return (
    <div className={styles.wrapper}>
      <div className={styles.frame}>
        {embedActive ? (
          <iframe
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
                onClick={() => setEmbedActive(true)}
                aria-label={`Preview ${title}`}
              >
                ▶ Preview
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
      </div>

      <div className={styles.meta}>
        <a href={videoURL} target="_blank" rel="noopener noreferrer" className={styles.title} title={title}>
          {title}
        </a>
        {author && <span className={styles.author}>{author}</span>}
      </div>
    </div>
  );
}
