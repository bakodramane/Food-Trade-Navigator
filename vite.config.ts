import {defineConfig} from 'vite';
import type {Plugin} from 'vite';

// The development server needs a websocket for hot reload and injects inline <style> tags.
// Production pages need neither, so the published Content-Security-Policy drops both allowances.
const productionCsp = (): Plugin => ({
  name: 'production-csp',
  apply: 'build',
  transformIndexHtml(html) {
    const strict = html
      .replace(" style-src 'self' 'unsafe-inline';", " style-src 'self';")
      .replace(" connect-src 'self' ws://localhost:* ws://127.0.0.1:*;", " connect-src 'self';");
    if (/unsafe-inline|ws:\/\//.test(strict)) throw new Error('Development CSP allowances remain in the production build');
    return strict;
  },
});

export default defineConfig({
  base: '/Food-Trade-Navigator/',
  server: {host: '127.0.0.1'},
  plugins: [productionCsp()],
});
