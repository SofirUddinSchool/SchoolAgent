<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ui } from '@/lib/state';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { toast } from '@/lib/utils';
import { useRouter } from 'vue-router';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const modes = ['in', 'up', 'reset'] as const;
type Mode = typeof modes[number];
const mode = ref<Mode>('in');

watch(() => ui.authOpen, open => { if (open) { busy.value = false; email.value = ''; pass.value = ''; pass2.value = ''; name.value = ''; mode.value = (open === 'up' || open === 'reset') ? open : 'in'; } });

const name = ref('');
const email = ref('');
const pass = ref('');
const pass2 = ref('');
const busy = ref(false);

function authError(e: any): string {
  const m = (e && (e.message || e.error_description)) || 'কিছু একটা ভুল হয়েছে';
  if (/Invalid login credentials/i.test(m)) return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়';
  if (/Email not confirmed/i.test(m)) return 'ইমেইল এখনো যাচাই হয়নি';
  if (/already registered|User already exists/i.test(m)) return 'এই ইমেইলে অ্যাকাউন্ট আছে — সাইন ইন করুন';
  if (/rate limit|too many/i.test(m)) return 'অনেকবার চেষ্টা হয়েছে — কিছুক্ষণ পরে আবার চেষ্টা করুন';
  return m;
}

function close() { ui.authOpen = false; }

async function submit(): Promise<void> {
  const em = email.value.trim();
  const pw = pass.value;
  const md = mode.value;
  if (!em) return toast('ইমেইল দিন', 'err');
  if (md !== 'reset' && pw.length < 6) return toast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষর', 'err');
  if (md === 'up' && pw !== pass2.value) return toast('দুইবার লেখা পাসওয়ার্ড মিলছে না', 'err');
  busy.value = true;
  const done = LOADER.start(md === 'up' ? 'অ্যাকাউন্ট তৈরি হচ্ছে…' : md === 'reset' ? 'লিংক পাঠানো হচ্ছে…' : 'সাইন ইন হচ্ছে…');
  try {
    if (md === 'up') {
      await AUTH.signUp(em, pw, name.value.trim());
      toast('স্বাগতম! অ্যাকাউন্ট তৈরি হয়েছে', 'ok');
      close(); go('dashboard');
    } else if (md === 'reset') {
      await AUTH.resetPassword(em);
      toast('রিসেট লিংক পাঠানো হয়েছে (ইনবক্স দেখুন)', 'ok');
      mode.value = 'in';
    } else {
      await AUTH.signIn(em, pw);
      toast('সাইন ইন সফল', 'ok');
      close(); go('dashboard');
    }
  } catch (e) {
    toast(authError(e), 'err');
    busy.value = false;
  } finally { done(); }
}

/* email confirmation link can land back with tokens in the URL */
async function handleRedirect(): Promise<boolean> {
  if (!/[#?&](access_token|error_description)=/.test(location.hash + location.search)) return false;
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (h.get('error_description')) { toast(h.get('error_description')!.replace(/\+/g, ' '), 'err'); return true; }
  if (h.get('access_token')) {
    await AUTH.restore();
    toast('ইমেইল যাচাই সম্পন্ন — সাইন ইন হয়েছে', 'ok');
    history.replaceState(null, '', location.pathname + location.search);
    return true;
  }
  return false;
}

defineExpose({ handleRedirect });
</script>

<template>
  <div v-if="ui.authOpen !== false" class="overlay" @click.self="close">
    <div class="dialog auth-dialog" role="dialog" aria-modal="true">
      <div class="auth-head">
        <div class="auth-mark"><i class="fa-solid fa-graduation-cap"></i></div>
        <div style="flex:1;min-width:0">
          <h3 style="margin:0">{{ mode === 'up' ? 'নতুন অ্যাকাউন্ট' : mode === 'reset' ? 'পাসওয়ার্ড রিসেট' : 'শিক্ষক অ্যাকাউন্টে সাইন ইন' }}</h3>
          <p class="muted small" style="margin:.15rem 0 0">লেসন প্ল্যান, ক্লাস টুলস ও প্রশ্ন ব্যবস্থাপনা</p>
        </div>
        <button class="icon-btn" aria-label="বন্ধ" @click="close"><i class="fa-solid fa-xmark"></i></button>
      </div>

      <div class="auth-tabs" role="tablist">
        <button class="auth-tab" :class="{ on: mode === 'in' }" @click="mode = 'in'"><i class="fa-solid fa-right-to-bracket"></i> সাইন ইন</button>
        <button class="auth-tab" :class="{ on: mode === 'up' }" @click="mode = 'up'"><i class="fa-solid fa-user-plus"></i> নতুন অ্যাকাউন্ট</button>
      </div>

      <template v-if="mode === 'up'">
        <label class="f" for="a-name">আপনার নাম</label>
        <input id="a-name" v-model="name" class="input" type="text" autocomplete="name" placeholder="শিক্ষকের নাম" />
      </template>
      <label class="f" for="a-email">ইমেইল</label>
      <input id="a-email" v-model="email" class="input" type="email" autocomplete="email" placeholder="you@school.edu" @keydown.enter="submit" />
      <template v-if="mode !== 'reset'">
        <label class="f" for="a-pass">পাসওয়ার্ড</label>
        <input id="a-pass" v-model="pass" class="input" type="password" :autocomplete="mode === 'up' ? 'new-password' : 'current-password'" placeholder="কমপক্ষে ৬ অক্ষর" @keydown.enter="submit" />
      </template>
      <template v-if="mode === 'up'">
        <label class="f" for="a-pass2">পাসওয়ার্ড আবার</label>
        <input id="a-pass2" v-model="pass2" class="input" type="password" autocomplete="new-password" @keydown.enter="submit" />
      </template>

      <p v-if="mode === 'reset'" class="tiny muted" style="margin-top:.6rem">পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হবে।</p>

      <div class="row-end mt">
        <button class="btn primary" :disabled="busy" @click="submit">
          <i v-if="mode === 'up'" class="fa-solid fa-user-plus"></i>
          <i v-else-if="mode === 'reset'" class="fa-solid fa-envelope"></i>
          <i v-else class="fa-solid fa-right-to-bracket"></i>
          {{ mode === 'up' ? 'অ্যাকাউন্ট খুলুন' : mode === 'reset' ? 'লিংক পাঠান' : 'সাইন ইন' }}
        </button>
      </div>

      <div class="spread mt">
        <button class="link-btn" @click="mode = 'reset'">পাসওয়ার্ড ভুলে গেছেন?</button>
        <span class="tiny muted"><i class="fa-solid fa-lock"></i> Supabase Auth</span>
      </div>
      <p class="tiny muted mt" style="margin-bottom:0">প্রথম যে অ্যাকাউন্ট তৈরি হবে সেটি স্বয়ংক্রিয়ভাবে <b>অ্যাডমিন</b> হবে — প্রশ্ন ও উত্তর ব্যবস্থাপনার পূর্ণ অধিকার পাবে।</p>
    </div>
  </div>
</template>
