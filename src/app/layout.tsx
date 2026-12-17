import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './globals.css';

const atSurtExp = localFont({
  src: '../../public/fonts/ATSurtExp/ATSurtExpDemibold.otf',
  weight: '600',
  style: 'normal',
  variable: '--font-at-surt',
  display: 'swap',
});

const allianceNo1 = localFont({
  src: [
    {
      path: '../../public/fonts/AllianceNo1/AllianceNo1Regular.otf',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../public/fonts/AllianceNo1/AllianceNo1Semibold.otf',
      weight: '600',
      style: 'normal',
    },
  ],
  variable: '--font-alliance',
  display: 'swap',
});

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: 'Voidtube | Trim & Download YouTube Videos',
  description:
    'Search any YouTube video or paste a URL, visually trim it with storyboard timelines powered by youtube-timeline, and download MP3 audio or MP4 video.',
  icons: {
    icon: `${basePath}/favicon.ico`,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${atSurtExp.variable} ${allianceNo1.variable}`}>
      <body>{children}</body>
    </html>
  );
}
