/* One shared Supabase client for the browser.
   Sessions live in cookies (via @supabase/ssr) so the server can see the
   signed-in teacher during SSR as well.                                  */
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config';

let client: SupabaseClient | null = null;
try {
  if (typeof document !== 'undefined') {
    client = createBrowserClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey);
  }
} catch (e) {
  console.warn('Supabase init failed', e);
}

export const sb: SupabaseClient | null = client;
