import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Done } from '@/components/done/Done';
import { DownloadFrame } from '@/components/download-frame/DownloadFrame';
import { PreviewEditor } from '@/components/preview-editor/PreviewEditor';
import { ProgressBar } from '@/components/progress-bar/ProgressBar';
import { RangeSlider } from '@/components/range-slider/RangeSlider';
import { Timeline } from '@/components/timeline/Timeline';

describe('Timeline component', () => {
  it('renders youtube-timeline data URI with clip-path matching selection', () => {
    render(
      <Timeline
        timelineImage="data:image/webp;base64,ZmFrZQ=="
        fallbackThumbnail="https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg"
        startPercent={20}
        endPercent={80}
      />,
    );

    const selected = screen.getByAltText('Video storyboard timeline');
    expect(selected).toHaveAttribute('src', 'data:image/webp;base64,ZmFrZQ==');
    expect(selected).toHaveStyle({ clipPath: 'inset(0 20% 0 20% round 10px)' });
  });

  it('falls back to video thumbnail when timeline is null', () => {
    render(
      <Timeline
        timelineImage={null}
        fallbackThumbnail="https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg"
        startPercent={0}
        endPercent={100}
      />,
    );

    expect(screen.getByAltText('Video storyboard timeline')).toHaveAttribute(
      'src',
      'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    );
  });
});

describe('RangeSlider component', () => {
  it('adjusts start and end handles via keyboard navigation', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<RangeSlider duration={100} value={[10, 90]} onChange={onChange} />);

    const startThumb = screen.getByRole('slider', { name: 'Trim start time' });
    startThumb.focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith([11, 90], 'start');

    const endThumb = screen.getByRole('slider', { name: 'Trim end time' });
    endThumb.focus();
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(onChange).toHaveBeenCalledWith([10, 80], 'end');
  });
});

describe('ProgressBar and Done components', () => {
  it('renders 0% progress without dropping falsy zero values', () => {
    render(
      <Done
        downloading
        progress={{ downloading: 0, processing: null }}
        filename={null}
        error={null}
        onCancel={vi.fn()}
        onBackToEditor={vi.fn()}
      />,
    );

    const bar = screen.getByRole('progressbar', { name: 'Downloading media' });
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('clamps progress bar values between 0 and 100', () => {
    render(<ProgressBar title="Processing" progress={142} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });
});

describe('DownloadFrame component', () => {
  it('triggers audio and video downloads', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();

    render(
      <DownloadFrame
        disabled={false}
        finished={false}
        downloading={false}
        readyDownloadUrl={null}
        readyFilename={null}
        onDownload={onDownload}
        onRetry={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /download audio/i }));
    expect(onDownload).toHaveBeenCalledWith('audio');

    await user.click(screen.getByRole('button', { name: /download video/i }));
    expect(onDownload).toHaveBeenCalledWith('video');
  });

  it('disables download buttons and displays notice in demo mode', () => {
    render(
      <DownloadFrame
        disabled={false}
        demoMode
        finished={false}
        downloading={false}
        readyDownloadUrl={null}
        readyFilename={null}
        onDownload={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /download audio/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /download video/i })).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(/demo mode/i);
  });
});

describe('PreviewEditor component', () => {
  const sampleVideo = {
    videoId: 'eRsGyueVLvQ',
    title: 'Sintel - Open Movie by Blender Foundation',
    author: 'Blender',
    duration: 888,
    videoURL: 'https://www.youtube.com/watch?v=eRsGyueVLvQ',
    thumbnail: 'https://i.ytimg.com/vi/eRsGyueVLvQ/hqdefault.jpg',
    timeline: '/demo/eRsGyueVLvQ.webp',
  };

  it('shows live scrub preview on handle adjustment and resets trim range', async () => {
    const user = userEvent.setup();
    const onRangeChange = vi.fn();

    render(<PreviewEditor video={sampleVideo} range={[120, 600]} onRangeChange={onRangeChange} loading={false} />);

    const startThumb = screen.getByRole('slider', { name: 'Trim start time' });
    startThumb.focus();
    await user.keyboard('{ArrowRight}');

    expect(onRangeChange).toHaveBeenCalledWith([121, 600]);
    expect(screen.getByTestId('scrub-preview')).toHaveTextContent('Start · 02:01');

    const resetButton = screen.getByRole('button', { name: /reset trim/i });
    await user.click(resetButton);
    expect(onRangeChange).toHaveBeenCalledWith([0, 888]);
  });

  it('activates embedded YouTube clip preview with start and end params', async () => {
    const user = userEvent.setup();

    const { container } = render(
      <PreviewEditor video={sampleVideo} range={[60, 180]} onRangeChange={vi.fn()} loading={false} />,
    );

    const previewButtons = screen.getAllByRole('button', { name: /preview clip/i });
    await user.click(previewButtons[0]!);

    const iframe = container.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe).toHaveAttribute('src', expect.stringContaining('start=60'));
    expect(iframe).toHaveAttribute('src', expect.stringContaining('end=180'));
  });
});
