import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Voidtube — Trim & Download YouTube Videos',
  description:
    'Search any YouTube video or paste a URL, visually trim it with storyboard timelines powered by youtube-timeline, and download MP3 audio or MP4 video.',
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
