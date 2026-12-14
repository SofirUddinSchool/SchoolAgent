/* ==========================================================================
   Runtime config.

   Values come from Vercel / .env (`VITE_*`) when present, and fall back to the
   publishable defaults below so the app works out of the box on any host.
   The Supabase anon key and the imgbb key are public client keys — never put
   a service_role key here.
   ========================================================================== */
const env = import.meta.env;

export const APP_CONFIG = {
  appName: 'My School',
  tagline: 'Subject Question Intelligence',
  /* The single admin account. New accounts cannot be registered. */
  adminEmail: env.VITE_ADMIN_EMAIL || 'sofiruddinschool@gmail.com',
  supabaseUrl: env.VITE_SUPABASE_URL || 'https://vdvhpphutinmmmcwxvau.supabase.co',
  supabaseAnonKey:
    env.VITE_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZkdmhwcGh1dGlubW1tY3d4dmF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTMxNzQsImV4cCI6MjExMjM2OTE3NH0.3fOInrGJdf62zV5QN47C30ODmSoCJHyHr92Y3Xrtoq8',
  bankDataUrl: 'data/questions.json',
  bankSource: 'Vocational-Intelligence (BTEB IoT Basics) question bank',
  pageSize: 30,
  autoSeedBank: true,
  imgbbKey: env.VITE_IMGBB_KEY || 'f3c12080238055cf04e5a657a47ee058',
  imgbbUrl: 'https://api.imgbb.com/1/upload',
  imageMaxMB: 5,
  imageMaxSide: 1600,
};

export type AppConfig = typeof APP_CONFIG;
