/* ==========================================================================
   Auth — Supabase email/password sessions, profile + role.
   Guests keep using the app exactly as before; signing in adds the teacher
   area (dashboard, lesson plans, class tools).
   ========================================================================== */
const AUTH = (() => {
  const cfg = window.APP_CONFIG;
  let client = null;
  let user = null;      // supabase user object
  let profile = null;   // row from public.profiles
  const listeners = new Set();

  function init() {
    if (!window.supabase) return null;
    try {
      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
    } catch (e) { console.warn('auth init failed', e); }
    return client;
  }

  const emit = () => listeners.forEach(fn => fn({ user, profile }));
  const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };

  async function loadProfile() {
    if (!client || !user) return null;
    const { data, error } = await client.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error) { console.warn('profile load failed', error.message); return null; }
    profile = data;
    return profile;
  }

  async function restore() {
    if (!client) return null;
    const { data } = await client.auth.getSession();
    user = data?.session?.user || null;
    if (user) await loadProfile();
    emit();
    client.auth.onAuthStateChange(async (event, session) => {
      user = session?.user || null;
      profile = user ? (await loadProfile()) : null;
      emit();
    });
    return user;
  }

  async function signUp(email, password, fullName) {
    if (!client) throw new Error('Supabase ক্লায়েন্ট লোড হয়নি');
    const { data, error } = await client.auth.signUp({
      email, password,
      options: { data: { full_name: fullName || '' }, emailRedirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
    if (!data.session) {
      /* email confirmation is on: try an immediate sign-in (self-hosted setups) */
      const r = await client.auth.signInWithPassword({ email, password });
      if (r.error) throw new Error('অ্যাকাউন্ট তৈরি হয়েছে — ইমেইল যাচাই করে সাইন ইন করুন');
      user = r.data.user;
    } else {
      user = data.user;
    }
    await loadProfile();
    emit();
    return user;
  }

  async function signIn(email, password) {
    if (!client) throw new Error('Supabase ক্লায়েন্ট লোড হয়নি');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user;
    await loadProfile();
    emit();
    return user;
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
    user = null; profile = null; emit();
  }

  async function resetPassword(email) {
    if (!client) throw new Error('Supabase ক্লায়েন্ট লোড হয়নি');
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin + location.pathname,
    });
    if (error) throw error;
  }

  async function updateProfile(patch) {
    if (!client || !user) throw new Error('সাইন ইন করা নেই');
    const { data, error } = await client.from('profiles').update(patch).eq('id', user.id).select().maybeSingle();
    if (error) throw error;
    profile = data || { ...profile, ...patch };
    emit();
    return profile;
  }

  const isSignedIn = () => !!user;
  const isAdmin = () => profile?.role === 'admin';
  const isTeacher = () => profile?.role === 'admin' || profile?.role === 'teacher';
  const email = () => user?.email || '';
  const displayName = () => profile?.full_name || user?.email?.split('@')[0] || 'শিক্ষক';

  return {
    init, restore, onChange, signUp, signIn, signOut, resetPassword, updateProfile,
    isSignedIn, isAdmin, isTeacher, email, displayName,
    get user() { return user; }, get profile() { return profile; },
    get client() { return client; },
  };
})();
