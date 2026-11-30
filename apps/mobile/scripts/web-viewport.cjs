// After `expo export --platform web`: settings iPhone only reads from the page itself at start-up.
// - viewport-fit=cover: the app fills the screen and knows the notch / home indicator sizes
//   (env(safe-area-inset-*)), so the bottom menu is padded instead of covered;
// - a translucent status bar over the app's own dark header (no white strip at the top);
// - a dark page background, so no white shows above or below the app.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'dist', 'index.html');
let html = fs.readFileSync(file, 'utf8');
html = html.replace(/<meta name="viewport" content="([^"]*)"\s*\/?>/, (m, c) =>
  c.includes('viewport-fit') ? m : `<meta name="viewport" content="${c}, viewport-fit=cover" />`,
);
if (!html.includes('viewport-fit=cover'))
  throw new Error('viewport meta not found in dist/index.html');
const head = [
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '<meta name="apple-mobile-web-app-title" content="Metis Fit" />',
  '<meta name="theme-color" content="#0A0A0A" />',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  '<link rel="manifest" href="/manifest.json" />',
  // The page itself never scrolls or bounces (only the app's own lists do), and the app starts
  // below the status bar: taps on the iPhone status bar never reach the page, so a back arrow
  // drawn there is visible but cannot be pressed. The safe-area library then reports top 0.
  '<style id="metis-page">' +
    'html,body,#root{background-color:#0A0A0A}' +
    'html,body{height:100%;overflow:hidden;overscroll-behavior:none}' +
    'body{position:fixed;inset:0;margin:0}' +
    '#root{box-sizing:border-box;padding-top:env(safe-area-inset-top);' +
    'padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}' +
    '</style>',
].join('\n    ');
if (!html.includes('id="metis-page"')) html = html.replace('</head>', `    ${head}\n  </head>`);
fs.writeFileSync(file, html);
console.log('index.html: viewport-fit, status bar and background set');
