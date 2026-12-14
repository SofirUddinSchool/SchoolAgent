/* Supabase client for the server (Vercel serverless render function).
   Uses cookie-based sessions via @supabase/ssr so a signed-in teacher is
   recognised during SSR (and the same cookie jar is shared with the browser
   client created in src/lib/supabase.ts).                               */
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config';

export interface CookieJar {
  getAll: () => { name: string; value: string }[];
  setAll: (cookies: { name: string; value: string; options?: Record<string, unknown> }[]) => void;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!k) continue;
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

export function makeServerSupabase(req: { headers: Record<string, string | string[] | undefined> }, res: { setHeader: (k: string, v: string | string[]) => void }): { sb: SupabaseClient; jar: CookieJar } {
  const header = req.headers.cookie;
  const store = parseCookies(Array.isArray(header) ? header.join('; ') : header);
  const setCookies: string[] = [];
  const jar: CookieJar = {
    getAll: () => Object.entries(store).map(([name, value]) => ({ name, value })),
    setAll: (cookies) => {
      for (const c of cookies) {
        store[c.name] = c.value;
        const opts = c.options || {};
        const parts = [`${c.name}=${encodeURIComponent(c.value)}`, 'Path=/', 'SameSite=Lax'];
        if (opts.maxAge != null) parts.push(`Max-Age=${opts.maxAge}`);
        if (opts.expires) { try { parts.push(`Expires=${new Date(String(opts.expires)).toUTCString()}`); } catch { /* ignore */ } }
        if (opts.domain) parts.push(`Domain=${opts.domain}`);
        if (opts.secure) parts.push('Secure');
        setCookies.push(parts.join('; '));
      }
      res.setHeader('Set-Cookie', setCookies);
    },
  };
  const sb = createServerClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, { cookies: jar });
  return { sb, jar };
}
