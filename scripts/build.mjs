import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

// 1. Ensure brand/skill SVG icons are freshly generated
execFileSync(process.execPath, [path.join(ROOT_DIR, 'scripts', 'generate-icons.mjs')], {
  cwd: ROOT_DIR,
  stdio: 'inherit',
});

// 2. Syntax check JS files
for (const jsRel of ['data/quotes.js', 'assets/js/portfolio.js']) {
  execFileSync(process.execPath, ['--check', path.join(ROOT_DIR, jsRel)], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });
}
if (fs.existsSync(path.join(ROOT_DIR, 'server.mjs'))) {
  execFileSync(process.execPath, ['--check', path.join(ROOT_DIR, 'server.mjs')], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });
}

// 3. Validate all 120 sequential animation frames exist
for (let i = 1; i <= 120; i += 1) {
  const frameName = `frame_${String(i).padStart(6, '0')}.png`;
  const framePath = path.join(ROOT_DIR, 'frames', frameName);
  if (!fs.existsSync(framePath)) {
    throw new Error(`Missing animation frame: frames/${frameName}`);
  }
}

// 4. Parse index.html to verify local assets & external link security attributes
const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
const assetMatches = [...html.matchAll(/(?:href|src|poster)="([^"]+)"/g)].map((m) => m[1]);
const missingAssets = [];

for (const ref of assetMatches) {
  if (
    ref.startsWith('http://') ||
    ref.startsWith('https://') ||
    ref.startsWith('mailto:') ||
    ref.startsWith('tel:') ||
    ref.startsWith('#') ||
    ref.startsWith('data:')
  ) {
    continue;
  }
  const cleanRef = ref.split('?')[0].split('#')[0];
  if (!fs.existsSync(path.join(ROOT_DIR, cleanRef))) {
    missingAssets.push(cleanRef);
  }
}

if (missingAssets.length > 0) {
  throw new Error(`Missing local asset(s) referenced in index.html: ${missingAssets.join(', ')}`);
}

// Ensure every target="_blank" anchor includes rel="noopener noreferrer"
const anchorTags = [...html.matchAll(/<a\b[^>]*>/gi)].map((m) => m[0]);
for (const tag of anchorTags) {
  if (/target="_blank"/i.test(tag)) {
    if (!/rel="[^"]*noopener[^"]*"/i.test(tag) || !/rel="[^"]*noreferrer[^"]*"/i.test(tag)) {
      throw new Error(`External link missing rel="noopener noreferrer": ${tag}`);
    }
  }
}

// 5. Build clean static output in dist/
fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

for (const file of ['index.html', 'styles.css', 'favicon.svg']) {
  fs.copyFileSync(path.join(ROOT_DIR, file), path.join(DIST_DIR, file));
}

fs.cpSync(path.join(ROOT_DIR, 'data'), path.join(DIST_DIR, 'data'), { recursive: true });
fs.cpSync(path.join(ROOT_DIR, 'assets'), path.join(DIST_DIR, 'assets'), { recursive: true });
fs.cpSync(path.join(ROOT_DIR, 'frames'), path.join(DIST_DIR, 'frames'), { recursive: true });

console.log(`Build succeeded: verified 120 frames, ${assetMatches.length} asset/link references, and wrote deployable bundle to ${DIST_DIR}`);
