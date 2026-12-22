// Build the Windows desktop app for orbit.
// Usage: node desktop/build-win.mjs [--skip-build]
// Output: orbit-desktop-win-x64.zip in the project root.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ELECTRON_VERSION = process.env.ELECTRON_VERSION || '45.8.2';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const stage = process.env.ORBIT_DESKTOP_STAGE || '/tmp/orbit-win-build';
const appDir = path.join(stage, 'Orbit');
const cacheDir = process.env.ORBIT_DESKTOP_CACHE || '/tmp/orbit-electron-cache';
const zipCache = path.join(cacheDir, `electron-v${ELECTRON_VERSION}-win32-x64.zip`);
const url = `https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-win32-x64.zip`;
const outZip = path.join(root, 'orbit-desktop-win-x64.zip');

if (!process.argv.includes('--skip-build')) {
  execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
}

const standalone = path.join(root, '.next', 'standalone');
if (!fs.existsSync(path.join(standalone, 'server.js'))) {
  throw new Error('Run "npm run build" first. .next/standalone/server.js is missing.');
}

fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });
fs.mkdirSync(cacheDir, { recursive: true });

if (!fs.existsSync(zipCache)) {
  console.log(`Downloading Electron ${ELECTRON_VERSION} for Windows...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Electron download failed: ${res.status}`);
  fs.writeFileSync(zipCache, Buffer.from(await res.arrayBuffer()));
}

execFileSync('unzip', ['-q', zipCache, '-d', appDir]);
fs.renameSync(path.join(appDir, 'electron.exe'), path.join(appDir, 'Orbit.exe'));

const resources = path.join(appDir, 'resources');
const bundled = path.join(resources, 'app');
fs.mkdirSync(bundled, { recursive: true });
fs.copyFileSync(path.join(here, 'main.js'), path.join(bundled, 'main.js'));
fs.copyFileSync(path.join(here, 'package.json'), path.join(bundled, 'package.json'));
fs.copyFileSync(path.join(root, 'app', 'icon.png'), path.join(bundled, 'icon.png'));

// Local orbit server (Next standalone build).
fs.cpSync(standalone, path.join(bundled, 'server'), { recursive: true });
fs.rmSync(path.join(bundled, 'server', 'data'), { recursive: true, force: true });
fs.cpSync(path.join(root, '.next', 'static'), path.join(bundled, 'server', '.next', 'static'), { recursive: true });
fs.cpSync(path.join(root, 'public'), path.join(bundled, 'server', 'public'), { recursive: true });

// Starter library, copied to the user's data folder on first run.
const seedDir = path.join(bundled, 'seed-data');
fs.mkdirSync(seedDir, { recursive: true });
fs.copyFileSync(path.join(root, 'data', 'seed.json'), path.join(seedDir, 'seed.json'));
fs.copyFileSync(path.join(root, 'data', 'audio_manifest.json'), path.join(seedDir, 'audio_manifest.json'));
fs.cpSync(path.join(root, 'data', 'uploads'), path.join(seedDir, 'uploads'), { recursive: true });

fs.writeFileSync(
  path.join(appDir, 'README.txt'),
  [
    'orbit for Windows',
    '',
    '1. Keep this whole folder together.',
    '2. Double-click Orbit.exe to open orbit.',
    '',
    'Your music library and uploads are saved in:',
    '%APPDATA%\\orbit\\data',
    '',
    'The starter library is copied there on first run.',
    'No install is needed. Delete this folder to remove the app.',
    '',
  ].join('\r\n'),
);

fs.rmSync(outZip, { force: true });
console.log('Packing zip...');
execFileSync('zip', ['-qrD', outZip, 'Orbit'], { cwd: stage, stdio: 'inherit' });
const size = (fs.statSync(outZip).size / (1024 * 1024)).toFixed(1);
console.log(`Done: ${outZip} (${size} MB)`);
