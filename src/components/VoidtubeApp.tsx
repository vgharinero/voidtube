'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Done, DownloadProgressState } from '@/components/done/Done';
import { DownloadFrame } from '@/components/download-frame/DownloadFrame';
import { CompactLogo, HeroHeader } from '@/components/logo/Logo';
import { PreviewEditor } from '@/components/preview-editor/PreviewEditor';
import { SearchBar } from '@/components/search/SearchBar';
import { DEMO_SAMPLES, findDemoSample } from '@/lib/demo-samples';
import { DownloadFormat, DownloadProgressEvent, TrimRange, VideoSearchResult } from '@/types/voidtube';

const INITIAL_PROGRESS: DownloadProgressState = {
  downloading: null,
  processing: null,
};

const IS_STATIC_DEMO = process.env.NEXT_PUBLIC_STATIC_DEMO === 'true';
const IS_DEMO_MODE = IS_STATIC_DEMO || process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

function triggerBrowserDownload(url: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function VoidtubeApp() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [demoFallbackNotice, setDemoFallbackNotice] = useState<string | null>(null);
  const [video, setVideo] = useState<VideoSearchResult | null>(null);
  const [range, setRange] = useState<TrimRange>([0, 0]);

  const [inDownloadView, setInDownloadView] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [progress, setProgress] = useState<DownloadProgressState>(INITIAL_PROGRESS);
  const [lastFormat, setLastFormat] = useState<DownloadFormat>('audio');
  const [readyDownloadUrl, setReadyDownloadUrl] = useState<string | null>(null);
  const [readyFilename, setReadyFilename] = useState<string | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const lastSearchedTermRef = useRef<string>('');

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      downloadAbortRef.current?.abort();
    };
  }, []);

  const resetDownloadState = useCallback(() => {
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
    setInDownloadView(false);
    setDownloading(false);
    setDownloadError(null);
    setProgress(INITIAL_PROGRESS);
    setReadyDownloadUrl(null);
    setReadyFilename(null);
  }, []);

  const handleReset = useCallback(() => {
    searchAbortRef.current?.abort();
    lastSearchedTermRef.current = '';
    resetDownloadState();
    setQuery('');
    setActive(false);
    setSearching(false);
    setSearchError(null);
    setDemoFallbackNotice(null);
    setVideo(null);
    setRange([0, 0]);
  }, [resetDownloadState]);

  const handleSearch = useCallback(
    async (term: string) => {
      if (!term) {
        searchAbortRef.current?.abort();
        lastSearchedTermRef.current = '';
        resetDownloadState();
        setActive(false);
        setSearching(false);
        setSearchError(null);
        setDemoFallbackNotice(null);
        setVideo(null);
        setRange([0, 0]);
        return;
      }

      if (term === lastSearchedTermRef.current) {
        return;
      }

      lastSearchedTermRef.current = term;
      searchAbortRef.current?.abort();

      resetDownloadState();
      setActive(true);
      setSearchError(null);
      setDemoFallbackNotice(null);

      if (IS_STATIC_DEMO) {
        const { sample, exactMatch } = findDemoSample(term);
        setVideo(sample);
        setRange([0, sample.duration]);
        setSearching(false);
        if (!exactMatch) {
          setDemoFallbackNotice('Showing a Creative Commons sample · Self-host with Docker to search any video.');
        }
        return;
      }

      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearching(true);

      try {
        const response = await fetch(`/api/search?term=${encodeURIComponent(term)}`, {
          signal: controller.signal,
        });

        const data = (await response.json()) as VideoSearchResult & { error?: string };
        if (!response.ok) {
          throw new Error(data.error || 'Could not find a playable video for that search.');
        }

        setVideo(data);
        setRange([0, data.duration]);
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        setVideo(null);
        setSearchError(error instanceof Error ? error.message : 'Something went wrong while searching.');
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    },
    [resetDownloadState],
  );

  const handleDownload = useCallback(
    async (format: DownloadFormat) => {
      if (!video) return;

      downloadAbortRef.current?.abort();
      const controller = new AbortController();
      downloadAbortRef.current = controller;

      setLastFormat(format);
      setInDownloadView(true);
      setDownloading(true);
      setDownloadError(null);
      setReadyDownloadUrl(null);
      setReadyFilename(null);
      setProgress({ downloading: 0, processing: null });

      const isTrimmed = range[0] > 0 || range[1] < video.duration;

      try {
        const response = await fetch('/api/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: video.videoURL,
            title: video.title,
            format,
            duration: video.duration,
            ...(isTrimmed ? { start: range[0], end: range[1] } : {}),
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errBody = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `Download request failed (${response.status}).`);
        }

        if (!response.body) {
          throw new Error('Server did not return a progress stream.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let completed = false;

        const processLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;

          const event = JSON.parse(trimmed) as DownloadProgressEvent;

          if (event.type === 'progress') {
            setProgress((prev) => ({
              downloading: event.stage === 'downloading' ? event.progress : (prev.downloading ?? 100),
              processing: event.stage === 'processing' ? event.progress : prev.processing,
            }));
          } else if (event.type === 'ready') {
            completed = true;
            const downloadUrl = `/api/download/${encodeURIComponent(event.jobId)}`;
            setReadyDownloadUrl(downloadUrl);
            setReadyFilename(event.filename);
            triggerBrowserDownload(downloadUrl, event.filename);
          } else if (event.type === 'error') {
            throw new Error(event.message || 'Download failed.');
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            processLine(line);
          }
        }

        if (buffer.trim()) {
          processLine(buffer);
        }

        if (!completed && !controller.signal.aborted) {
          throw new Error('Download ended unexpectedly before the file was ready.');
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        setDownloadError(error instanceof Error ? error.message : 'Download failed. Please try again.');
      } finally {
        if (!controller.signal.aborted) {
          setDownloading(false);
        }
      }
    },
    [range, video],
  );

  const handleCancelDownload = useCallback(() => {
    resetDownloadState();
  }, [resetDownloadState]);

  const handleRetrySearch = useCallback(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    lastSearchedTermRef.current = '';
    void handleSearch(trimmed);
  }, [handleSearch, query]);

  return (
    <main className="app">
      <CompactLogo compact={active} onReset={handleReset} />

      <section className="content" aria-label="Voidtube workspace">
        <HeroHeader compact={active} />
        <SearchBar value={query} onChange={setQuery} onSearch={handleSearch} onClear={handleReset} />

        {IS_STATIC_DEMO && (
          <div className="demo-samples" role="group" aria-label="Creative Commons sample videos">
            <span className="demo-samples-label">Try a sample:</span>
            {DEMO_SAMPLES.map((sample) => (
              <button
                key={sample.videoId}
                type="button"
                className="demo-sample-pill"
                aria-pressed={video?.videoId === sample.videoId}
                onClick={() => {
                  setQuery(sample.shortLabel);
                  void handleSearch(sample.shortLabel);
                }}
              >
                {sample.shortLabel}
              </button>
            ))}
          </div>
        )}

        {demoFallbackNotice && <p className="demo-fallback-note">{demoFallbackNotice}</p>}

        <div
          className="searching-content"
          style={{
            maxHeight: active ? '1200px' : '0px',
            opacity: active ? 1 : 0,
            pointerEvents: active ? 'auto' : 'none',
          }}
        >
          {searchError ? (
            <div className="status-banner" role="alert">
              <span>{searchError}</span>
              <button type="button" className="status-banner-action" onClick={handleRetrySearch}>
                Retry search
              </button>
            </div>
          ) : inDownloadView ? (
            <Done
              downloading={downloading}
              progress={progress}
              filename={readyFilename}
              error={downloadError}
              onCancel={handleCancelDownload}
              onBackToEditor={resetDownloadState}
            />
          ) : (
            <PreviewEditor
              key={video?.videoId ?? 'empty'}
              video={video}
              range={range}
              onRangeChange={setRange}
              loading={searching}
            />
          )}

          {!searchError && (
            <DownloadFrame
              disabled={searching || !video || downloading}
              demoMode={IS_DEMO_MODE}
              finished={inDownloadView}
              downloading={downloading}
              readyDownloadUrl={readyDownloadUrl}
              readyFilename={readyFilename}
              onDownload={handleDownload}
              onRetry={() => void handleDownload(lastFormat)}
            />
          )}
        </div>
      </section>

      <footer className="app-footer">
        <p>For personal &amp; educational use with content you own or have permission to download.</p>
        <p>
          © 2022–{new Date().getFullYear()}{' '}
          <a href="https://github.com/vgharinero" target="_blank" rel="noopener noreferrer">
            @vgharinero
          </a>{' '}
          · Powered by{' '}
          <a href="https://github.com/vgharinero/youtube-timeline" target="_blank" rel="noopener noreferrer">
            youtube-timeline
          </a>
        </p>
      </footer>
    </main>
  );
}
