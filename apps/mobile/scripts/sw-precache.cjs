// After `expo export --platform web`: tells the service worker (dist/sw.js) which app files to
// save at install, so the app opens without internet. The version changes with the file list,
// so each deploy installs a fresh copy and old copies are removed.
const { createHash } = require('crypto');
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else files.push('/' + path.relative(dist, p).split(path.sep).join('/'));
  }
};
walk(path.join(dist, '_expo'));
walk(path.join(dist, 'assets'));

// Only the font weights the app loads (the font packages ship every weight).
const FONTS =
  /(Montserrat_(400Regular|500Medium|600SemiBold|700Bold|800ExtraBold)|Syncopate_700Bold)\./;
const keep = files.filter((f) => (f.endsWith('.ttf') ? FONTS.test(f) : !f.endsWith('.map')));
const precache = [
  ...keep,
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/favicon.ico',
];

const sw = path.join(dist, 'sw.js');
let src = fs.readFileSync(sw, 'utf8');
// New app files or a changed worker: a new version (fresh copy installed, old one removed).
const version = createHash('sha256')
  .update(src + precache.join('\n'))
  .digest('hex')
  .slice(0, 12);
if (!src.includes("const VERSION = 'dev';") || !src.includes('const PRECACHE = [];'))
  throw new Error('sw.js placeholders not found');
src = src
  .replace("const VERSION = 'dev';", `const VERSION = '${version}';`)
  .replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(precache)};`);
fs.writeFileSync(sw, src);
const kb = keep.reduce((n, f) => n + fs.statSync(path.join(dist, f)).size, 0) / 1024;
console.log(
  `sw.js: ${precache.length} files to save offline (${Math.round(kb)} KB), version ${version}`,
);
