// After `expo export --platform web`: let the page reach under the iPhone home indicator and
// report its height (env(safe-area-inset-bottom)), so the bottom menu is padded instead of covered.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'dist', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const next = html.replace(/<meta name="viewport" content="([^"]*)"\s*\/?>/, (m, c) =>
  c.includes('viewport-fit') ? m : `<meta name="viewport" content="${c}, viewport-fit=cover" />`,
);
if (!next.includes('viewport-fit=cover'))
  throw new Error('viewport meta not found in dist/index.html');
fs.writeFileSync(file, next);
console.log('viewport-fit=cover set');
