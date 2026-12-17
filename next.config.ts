import type { NextConfig } from 'next';

const isStaticExport = process.env.BUILD_STATIC_EXPORT === '1';
const basePath = isStaticExport ? (process.env.NEXT_PUBLIC_BASE_PATH ?? '') : '';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(isStaticExport
    ? {
        output: 'export',
        basePath,
        trailingSlash: true,
      }
    : process.env.BUILD_STANDALONE === '1'
      ? { output: 'standalone' }
      : {}),
  serverExternalPackages: ['ffmpeg-static', 'youtube-dl-exec', 'youtube-timeline', 'sharp'],
  images: {
    unoptimized: isStaticExport,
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
