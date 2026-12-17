import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoidtubeApp } from '@/components/VoidtubeApp';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('VoidtubeApp', () => {
  it('searches a video, renders timeline preview, and handles search errors gracefully', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          videoId: 'aqz-KE-bpKQ',
          title: 'Big Buck Bunny 60fps 4K - Official Blender Open Movie',
          author: 'Blender',
          duration: 634,
          videoURL: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
          thumbnail: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
          timeline: 'data:image/webp;base64,ZmFrZQ==',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<VoidtubeApp />);

    expect(screen.getByText(/for personal & educational use/i)).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: /search youtube/i });
    await user.type(input, 'big buck bunny{Enter}');

    await waitFor(() => {
      expect(screen.getByText('Big Buck Bunny 60fps 4K - Official Blender Open Movie')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/search?term=big%20buck%20bunny',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getByAltText('Video storyboard timeline')).toHaveAttribute('src', 'data:image/webp;base64,ZmFrZQ==');
    expect(screen.getByRole('button', { name: /download audio/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /download video/i })).toBeEnabled();
  });

  it('displays an error banner with retry button when search fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'No downloadable video found for that query.' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<VoidtubeApp />);

    const input = screen.getByRole('textbox', { name: /search youtube/i });
    await user.type(input, 'unknownxyz{Enter}');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('No downloadable video found for that query.');
    });
    expect(screen.getByRole('button', { name: /retry search/i })).toBeInTheDocument();
  });
});
