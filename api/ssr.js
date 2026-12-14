/* Vercel serverless function — server-renders every page.
   - serves the pre-rendered HTML shell (dist/client/index.html)
   - runs the bundled SSR entry (dist/server/entry-server.js)
   - returns clean URLs (no hash routing)                              */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export default async function handler(req, res) {
  try {
    const url = String(req.url || '/').split('?')[0];
    const root = process.cwd();
    /* static assets / API are handled by Vercel before this function */
    let template = '';
    const candidates = [
      path.join(root, 'dist', 'client', '_shell.html'),
      path.join(root, 'dist', 'client', 'index.html'),
      path.join(root, 'dist', 'index.html'),
    ];
    for (const c of candidates) {
      try { template = await readFile(c, 'utf8'); break; } catch { /* next */ }
    }
    if (!template) {
      res.statusCode = 500; res.end('Template missing'); return;
    }
    const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host || 'localhost'}`;
    const mod = await import('../dist/server/entry-server.js');
    const { html, head, title, description } = await mod.render(url, { req, res }, origin);
    const escHtml = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const out = template
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escHtml(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${escHtml(description)}" />`)
      .replace('<div id="app"></div>', `<div id="app">${html}</div>`)
      .replace('</head>', `${head}\n</head>`);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const cookieHeader = req.headers.cookie || '';
    res.setHeader('Cache-Control', cookieHeader ? 'private, no-store' : 'public, s-maxage=30, stale-while-revalidate=120');
    res.end(out);
  } catch (e) {
    console.error('SSR failed', e);
    try {
      const root = process.cwd();
      const fallback = await readFile(path.join(root, 'dist', 'client', '_shell.html'), 'utf8')
        .catch(() => readFile(path.join(root, 'dist', 'client', 'index.html'), 'utf8'))
        .catch(() => readFile(path.join(root, 'dist', 'index.html'), 'utf8'));
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(fallback);
    } catch {
      res.statusCode = 500;
      res.end('Server error');
    }
  }
}
