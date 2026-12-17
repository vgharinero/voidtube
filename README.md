# Voidtube

[![CI](https://github.com/vgharinero/voidtube/actions/workflows/ci.yml/badge.svg)](https://github.com/vgharinero/voidtube/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/demo-GitHub%20Pages-f3581e.svg)](https://vgharinero.github.io/voidtube/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org)
[![Node.js >= 20.9](https://img.shields.io/badge/Node.js-%3E%3D20.9-339933.svg)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

A web app to search YouTube (or paste a link), trim a video visually on its storyboard timeline using [`youtube-timeline`](https://github.com/vgharinero/youtube-timeline), and export it as MP3 or MP4.

**[Live demo on GitHub Pages](https://vgharinero.github.io/voidtube/)** (uses pre-generated Creative Commons samples; run locally or with Docker for live YouTube search and downloads).

![Voidtube trim editor](./assets/editor.png)

<details>
<summary>Landing screen</summary>

![Voidtube landing screen](./assets/landing.png)

</details>

## What it does

- **Search or URL input:** Accepts YouTube search queries, standard URLs (`watch`, `youtu.be`, `shorts`, `embed`, `music`), or raw 11-character video IDs with no API key required.
- **Storyboard trim slider:** Uses [`youtube-timeline`](https://github.com/vgharinero/youtube-timeline) to stitch a WebP preview strip and overlays a dual-handle range slider (pointer drag and keyboard arrows) with timestamp tooltips.
- **MP3 and MP4 export:** Uses `yt-dlp` and `ffmpeg` to produce 192 kbps `.mp3` audio or H.264/AAC `.mp4` video, trimmed to the selected range.
- **Streaming progress:** Streams download and processing progress over NDJSON, then serves the finished file as a binary attachment with automatic temporary-file cleanup and cancel support.
- **Docker ready:** Includes a multi-stage `Dockerfile` and `docker-compose.yml` bundling Next.js standalone, `yt-dlp`, and `ffmpeg`.

## Architecture

- `GET /api/search?term=...` resolves a URL or search query via YouTube's watch page / Innertube API and generates the storyboard strip with `youtube-timeline`.
- `POST /api/download` runs `yt-dlp` and `ffmpeg` in the background, streaming NDJSON progress updates until the file is ready.
- `GET /api/download/:jobId` streams the generated `.mp3` or `.mp4` file back to the browser and cleans up expired temp files automatically.
- `GET /api/health` returns `{ "status": "ok" }` for container health checks.

## Local setup

Requires **Node.js 20.9+**, `yt-dlp`, and `ffmpeg`.

```bash
# Install dependencies
npm install

# Download local yt-dlp and ffmpeg binaries (skip if already installed globally)
npm run setup:binaries

# Start the dev server
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## Docker

Because Voidtube runs `yt-dlp` and `ffmpeg` for media processing, container-based hosting (Docker, Railway, Render, Fly.io, or a VPS) works much better than short-lived serverless functions.

```bash
docker compose up --build
```

Or directly with Docker:

```bash
docker build -t voidtube .
docker run -p 3000:3000 voidtube
```

## Configuration

Copy `.env.example` to `.env.local` to override any default:

| Variable                     | Default                            | Description                                                     |
| ---------------------------- | ---------------------------------- | --------------------------------------------------------------- |
| `PORT`                       | `3000`                             | HTTP port for `npm start` and Docker.                           |
| `YT_DLP_PATH`                | System `yt-dlp` or local binary    | Explicit path to the `yt-dlp` executable.                       |
| `FFMPEG_PATH`                | System `ffmpeg` or `ffmpeg-static` | Explicit path to the `ffmpeg` executable.                       |
| `MAX_VIDEO_DURATION_SECONDS` | `7200` (2 hours)                   | Maximum downloadable clip or video duration in seconds.         |
| `DOWNLOAD_TTL_MS`            | `300000` (5 minutes)               | Time before temporary download files are deleted.               |
| `DEMO_MODE`                  | `false`                            | Disables `/api/download` endpoints with HTTP `403`.             |
| `NEXT_PUBLIC_DEMO_MODE`      | `false`                            | Disables download buttons in the UI and shows a self-host note. |

### Demo mode

To host a read-only preview without exposing server-side downloads:

```bash
DEMO_MODE=true
NEXT_PUBLIC_DEMO_MODE=true
```

To build the static GitHub Pages bundle (with bundled Creative Commons samples):

```bash
npm run build:pages
```

## Scripts

```bash
npm test              # Run unit, API, and component tests (Vitest)
npm run test:coverage # Run tests with coverage
npm run typecheck     # TypeScript check
npm run lint          # ESLint
npm run format:check  # Prettier check
npm run build         # Production Next.js build
```

## Disclaimer

Voidtube is a personal and educational project built around [`youtube-timeline`](https://github.com/vgharinero/youtube-timeline). Please respect copyright laws and YouTube's Terms of Service, and only download content you own or have permission to use.

## License

[MIT](./LICENSE) © Víctor Granados
