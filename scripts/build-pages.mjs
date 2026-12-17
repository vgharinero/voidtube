import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const apiDir = path.join(rootDir, 'src', 'app', 'api');
const backupDir = path.join(rootDir, '.api-routes-backup');
const nextDir = path.join(rootDir, '.next');
const outDir = path.join(rootDir, 'out');

if (fs.existsSync(backupDir)) {
  throw new Error(`Found leftover backup directory at ${backupDir}. Restore it manually before building.`);
}

const hadApiDir = fs.existsSync(apiDir);
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '/voidtube';

try {
  // Static export (`output: 'export'`) does not allow dynamic Route Handlers.
  if (hadApiDir) {
    fs.renameSync(apiDir, backupDir);
  }
  fs.rmSync(nextDir, { recursive: true, force: true });
  fs.rmSync(outDir, { recursive: true, force: true });

  const nextBin = path.join(rootDir, 'node_modules', '.bin', process.platform === 'win32' ? 'next.cmd' : 'next');
  execFileSync(nextBin, ['build'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      BUILD_STATIC_EXPORT: '1',
      NEXT_PUBLIC_DEMO_MODE: 'true',
      NEXT_PUBLIC_STATIC_DEMO: 'true',
      NEXT_PUBLIC_BASE_PATH: basePath,
      NEXT_TELEMETRY_DISABLED: '1',
    },
  });

  // Prevent GitHub Pages Jekyll from ignoring Next.js `_next/` assets.
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  console.log(`Static GitHub Pages bundle ready in ${outDir} (basePath: ${basePath || '/'})`);
} finally {
  if (hadApiDir && fs.existsSync(backupDir)) {
    fs.renameSync(backupDir, apiDir);
  }
}
