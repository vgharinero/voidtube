import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');

async function ensureYtDlp() {
  const isWin = process.platform === 'win32';
  const binaryName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
  const binDir = path.join(rootDir, 'node_modules', 'youtube-dl-exec', 'bin');
  const targetPath = path.join(binDir, binaryName);

  if (fs.existsSync(targetPath)) {
    console.log(`yt-dlp already installed at ${targetPath}`);
    return;
  }

  const downloadUrl = isWin
    ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
    : process.platform === 'darwin'
      ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos'
      : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';

  console.log(`Downloading yt-dlp from ${downloadUrl}...`);
  const response = await fetch(downloadUrl, { redirect: 'follow' });
  if (!response.ok) {
    throw new Error(`Failed to download yt-dlp (HTTP ${response.status})`);
  }

  await fsp.mkdir(binDir, { recursive: true });
  const buffer = Buffer.from(await response.arrayBuffer());
  await fsp.writeFile(targetPath, buffer);
  if (!isWin) {
    await fsp.chmod(targetPath, 0o755);
  }
  console.log(`Installed yt-dlp (${(buffer.length / 1024 / 1024).toFixed(1)} MiB) -> ${targetPath}`);
}

function ensureFfmpeg() {
  const ffmpegStaticDir = path.join(rootDir, 'node_modules', 'ffmpeg-static');
  const ffmpegBin = path.join(ffmpegStaticDir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (fs.existsSync(ffmpegBin)) {
    console.log(`ffmpeg already installed at ${ffmpegBin}`);
    return;
  }

  const installScript = path.join(ffmpegStaticDir, 'install.js');
  if (fs.existsSync(installScript)) {
    console.log('Downloading ffmpeg-static binary...');
    execFileSync(process.execPath, [installScript], { stdio: 'inherit' });
  }
}

async function main() {
  const onlyYtDlp = process.argv.includes('--yt-dlp-only');
  await ensureYtDlp();
  if (!onlyYtDlp) {
    ensureFfmpeg();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
