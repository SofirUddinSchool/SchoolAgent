<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ui } from '@/lib/state';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { toast } from '@/lib/utils';
import { useRouter } from 'vue-router';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

/* Registration is closed: there is exactly one admin account. */
const mode = ref<'in' | 'reset'>('in');

watch(() => ui.authOpen, open => {
  if (!open) return;
  busy.value = false;
  email.value = '';
  pass.value = '';
  mode.value = open === 'reset' ? 'reset' : 'in';
});

const email = ref('');
const pass = ref('');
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
  busy.value = true;
  const done = LOADER.start(md === 'reset' ? 'লিংক পাঠানো হচ্ছে…' : 'সাইন ইন হচ্ছে…');
  try {
    if (md === 'reset') {
      await AUTH.resetPassword(em);
      toast('রিসেট লিংক পাঠানো হয়েছে (ইনবক্স দেখুন)', 'ok');
      mode.value = 'in';
    } else {
      const user = await AUTH.signIn(em, pw);
      const emailNow = (user?.email || em).toLowerCase();
      toast('সাইন ইন সফল', 'ok');
      close();
      go(AUTH.isAdminEmail(emailNow) ? 'dashboard' : 'home');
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
          <h3 style="margin:0">{{ mode === 'reset' ? 'পাসওয়ার্ড রিসেট' : 'অ্যাডমিন সাইন ইন' }}</h3>
          <p class="muted small" style="margin:.15rem 0 0">প্রশ্ন ও উত্তর ব্যবস্থাপনা, লেসন প্ল্যান ও ক্লাস টুলস</p>
        </div>
        <button class="icon-btn" aria-label="বন্ধ" @click="close"><i class="fa-solid fa-xmark"></i></button>
      </div>

      <label class="f" for="a-email">ইমেইল</label>
      <input id="a-email" v-model="email" class="input" type="email" autocomplete="email" placeholder="admin@school.edu" @keydown.enter="submit" />
      <template v-if="mode !== 'reset'">
        <label class="f" for="a-pass">পাসওয়ার্ড</label>
        <input id="a-pass" v-model="pass" class="input" type="password" autocomplete="current-password" placeholder="পাসওয়ার্ড" @keydown.enter="submit" />
      </template>

      <p v-if="mode === 'reset'" class="tiny muted" style="margin-top:.6rem">পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হবে।</p>

      <div class="row-end mt">
        <button class="btn primary" :disabled="busy" @click="submit">
          <i v-if="mode === 'reset'" class="fa-solid fa-envelope"></i>
          <i v-else class="fa-solid fa-right-to-bracket"></i>
          {{ mode === 'reset' ? 'লিংক পাঠান' : 'সাইন ইন' }}
        </button>
      </div>

      <div class="spread mt">
        <button class="link-btn" @click="mode = 'reset'">পাসওয়ার্ড ভুলে গেছেন?</button>
        <span class="tiny muted"><i class="fa-solid fa-lock"></i> Supabase Auth</span>
      </div>
      <p class="tiny muted mt" style="margin-bottom:0"><i class="fa-solid fa-lock"></i> নতুন অ্যাকাউন্ট খোলা বন্ধ। শুধু নির্ধারিত <b>একটি অ্যাডমিন</b> অ্যাকাউন্ট দিয়ে সাইন ইন করা যায়।</p>
    </div>
  </div>
</template>
