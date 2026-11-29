import { Platform } from 'react-native';
import { color } from '@/theme';

/**
 * Web only: what phones need for "Add to Home Screen" (the M icon, the name "Metis Fit",
 * full-screen start). The same tags are written into index.html at export (scripts/web-viewport.cjs),
 * because iPhone reads them only from the page itself; the status bar is translucent over the app's
 * dark header, and screens keep clear of it with the safe-area padding.
 */
export function applyWebHead() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const add = (tag: 'meta' | 'link', attrs: Record<string, string>) => {
    const key = tag === 'meta' ? `meta[name="${attrs.name}"]` : `link[rel="${attrs.rel}"]`;
    if (document.head.querySelector(key)) return;
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  };
  add('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' });
  add('link', { rel: 'manifest', href: '/manifest.json' });
  add('meta', { name: 'apple-mobile-web-app-title', content: 'Metis Fit' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' });
  add('meta', { name: 'theme-color', content: '#0A0A0A' });
  // Text fields already show their own border; the browser's extra focus ring looked broken.
  if (!document.getElementById('metis-web-css')) {
    const css = document.createElement('style');
    css.id = 'metis-web-css';
    // iPhone zooms the page into any field with text under 16px; on touch screens they get 16px.
    css.textContent =
      'input:focus,textarea:focus{outline:none}' +
      '@media (pointer:coarse){input,textarea,select{font-size:16px!important}}' +
      // Saved passwords filled in by the browser keep the dark field instead of a light blue one.
      'input:-webkit-autofill,input:-webkit-autofill:hover,input:-webkit-autofill:focus{' +
      `-webkit-text-fill-color:${color.text.primary};caret-color:${color.text.primary};` +
      `-webkit-box-shadow:0 0 0 1000px ${color.bg.surface2} inset;transition:background-color 9999s}`;
    document.head.appendChild(css);
  }
}
