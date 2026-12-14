/* ==========================================================================
   Auth — Supabase email/password sessions, profile + role.
   Guests keep using the app; signing in adds the teacher area.
   ========================================================================== */
import { reactive } from 'vue';
import type { User } from '@supabase/supabase-js';
import { sb } from '@/lib/supabase';
import type { Profile } from '@/types';

export const authState = reactive({
  user: null as User | null,
  profile: null as Profile | null,
  initialized: false,
});

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach(fn => fn()); }

async function loadProfile(): Promise<Profile | null> {
  if (!sb || !authState.user) return null;
  const { data, error } = await sb.from('profiles').select('*').eq('id', authState.user.id).maybeSingle();
  if (error) { console.warn('profile load failed', error.message); return null; }
  authState.profile = (data as Profile | null) || null;
  return authState.profile;
}

export const AUTH = {
  state: authState,
  onChange(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); },

  async restore(): Promise<User | null> {
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    authState.user = data?.session?.user || null;
    if (authState.user) await loadProfile();
    emit();
    sb.auth.onAuthStateChange(async (_event, session) => {
      authState.user = session?.user || null;
      authState.profile = null;
      if (authState.user) await loadProfile();
      emit();
    });
    return authState.user;
  },

  async signUp(email: string, password: string, fullName = ''): Promise<User | null> {
    if (!sb) throw new Error('Supabase ক্লায়েন্ট লোড হয়নি');
    const { data, error } = await sb.auth.signUp({
      email, password,
      options: { data: { full_name: fullName || '' }, emailRedirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
    if (!data.session) {
      const r = await sb.auth.signInWithPassword({ email, password });
      if (r.error) throw new Error('অ্যাকাউন্ট তৈরি হয়েছে — ইমেইল যাচাই করে সাইন ইন করুন');
      authState.user = r.data.user;
    } else {
      authState.user = data.user;
    }
    await loadProfile();
    emit();
    return authState.user;
  },

  async signIn(email: string, password: string): Promise<User | null> {
    if (!sb) throw new Error('Supabase ক্লায়েন্ট লোড হয়নি');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    authState.user = data.user;
    await loadProfile();
    emit();
    return authState.user;
  },

  async signOut(): Promise<void> {
    if (!sb) return;
    await sb.auth.signOut();
    authState.user = null;
    authState.profile = null;
    emit();
  },

  async resetPassword(email: string): Promise<void> {
    if (!sb) throw new Error('Supabase ক্লায়েন্ট লোড হয়নি');
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin + location.pathname,
    });
    if (error) throw error;
  },

  async updateProfile(patch: Partial<Profile>): Promise<Profile | null> {
    if (!sb || !authState.user) throw new Error('সাইন ইন করা নেই');
    const { data, error } = await sb.from('profiles').update(patch).eq('id', authState.user.id).select().maybeSingle();
    if (error) throw error;
    authState.profile = (data as Profile) || { ...(authState.profile as Profile), ...patch };
    emit();
    return authState.profile;
  },

  async updatePassword(password: string): Promise<void> {
    if (!sb) throw new Error('Supabase ক্লায়েন্ট লোড হয়নি');
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw error;
  },

  isSignedIn: (): boolean => !!authState.user,
  isAdmin: (): boolean => authState.profile?.role === 'admin',
  isTeacher: (): boolean => authState.profile?.role === 'admin' || authState.profile?.role === 'teacher',
  email: (): string => authState.user?.email || '',
  displayName: (): string => authState.profile?.full_name || authState.user?.email?.split('@')[0] || 'শিক্ষক',
  get user() { return authState.user; },
  get profile() { return authState.profile; },
};
