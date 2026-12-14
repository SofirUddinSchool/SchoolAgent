/* One shared Supabase client for the whole app. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config';

let client: SupabaseClient | null = null;
try {
  client = createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
} catch (e) {
  console.warn('Supabase init failed', e);
}

export const sb: SupabaseClient | null = client;
