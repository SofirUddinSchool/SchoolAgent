/* ==========================================================================
   My School · Subject Question Intelligence — runtime config
   The anon key below is a *publishable* key (safe for browsers).
   Never put the service_role / secret key here.
   ========================================================================== */
window.APP_CONFIG = {
  appName: 'My School',
  tagline: 'Subject Question Intelligence',
  supabaseUrl: 'https://vdvhpphutinmmmcwxvau.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZkdmhwcGh1dGlubW1tY3d4dmF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTMxNzQsImV4cCI6MjExMjM2OTE3NH0.3fOInrGJdf62zV5QN47C30ODmSoCJHyHr92Y3Xrtoq8',
  bankDataUrl: 'data/questions.json',   // bundled offline copy of the bank
  bankSource: 'Vocational-Intelligence (BTEB IoT Basics) question bank',
  pageSize: 30,
  autoSeedBank: true,                    // upload bundled bank to Supabase on first run
  /* Image hosting for answers (rich-text editor). This is imgbb's public
     client key — not a secret, and it can be rotated at https://imgbb.com.
     Leave it empty to switch image uploads off. */
  imgbbKey: 'f3c12080238055cf04e5a657a47ee058',
  imgbbUrl: 'https://api.imgbb.com/1/upload',
  imageMaxMB: 5,                         // refuse bigger files before uploading
  imageMaxSide: 1600,                    // downscale longer side (px) in the browser
};
