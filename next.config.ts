import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(process.env.BUILD_STANDALONE === '1' ? { output: 'standalone' } : {}),
  serverExternalPackages: ['ffmpeg-static', 'youtube-dl-exec', 'youtube-timeline', 'sharp'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
      },
      {
        protocol: 'https',
        hostname: 'i9.ytimg.com',
      },
    ],
  },
};

export default nextConfig;
