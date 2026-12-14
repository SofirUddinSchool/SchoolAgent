<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { AUTH } from '@/lib/auth';
import type { Profile } from '@/types';
import { LOADER } from '@/lib/loading';
import { toast } from '@/lib/utils';
import { emitOpenAuth } from '@/lib/auth-ui';
import { useRouter } from 'vue-router';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const p = computed<Partial<Profile>>(() => AUTH.profile || {});
const role = computed(() => p.value.role || 'teacher');
const fullName = ref('');
const school = ref('');
const newPass = ref('');

watch(() => AUTH.profile, () => { fullName.value = p.value.full_name || ''; school.value = p.value.school || ''; }, { immediate: true });

async function saveProfile() {
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try { await AUTH.updateProfile({ full_name: fullName.value.trim(), school: school.value.trim() }); done(); toast('প্রোফাইল সংরক্ষিত', 'ok'); }
  catch (e: any) { done(); toast(e?.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
}
async function signOut() {
  const done = LOADER.start('সাইন আউট হচ্ছে…');
  await AUTH.signOut(); done(); toast('সাইন আউট হয়েছে'); go('home');
}
async function changePass() {
  if (!newPass.value) return;
  if (newPass.value.length < 6) { toast('পাসওয়ার্ড ছোট', 'err'); return; }
  const done = LOADER.start('পাসওয়ার্ড বদলানো হচ্ছে…');
  try { await AUTH.updatePassword(newPass.value); done(); newPass.value = ''; toast('পাসওয়ার্ড বদলানো হয়েছে', 'ok'); }
  catch (e: any) { done(); toast(e?.message || 'ব্যর্থ', 'err'); }
}
const roleLabel = computed(() => role.value === 'admin' ? 'অ্যাডমিন — পূর্ণ অধিকার' : role.value === 'teacher' ? 'শিক্ষক' : 'শিক্ষার্থী');
</script>

<template>
  <div>
    <div class="view-head">
      <div>
        <h1><i class="fa-solid fa-right-to-bracket"></i> অ্যাকাউন্ট</h1>
        <p class="muted" style="margin:0">শিক্ষক অ্যাকাউন্টে সাইন ইন করে ড্যাশবোর্ড, লেসন প্ল্যান ও ক্লাস টুলস ব্যবহার করুন।</p>
      </div>
    </div>

    <div v-if="!AUTH.isSignedIn()" class="card empty">
      <span class="big"><i class="fa-solid fa-lock"></i></span>
      <b>সাইন ইন করা নেই</b>
      <p class="muted">গেস্ট হিসেবে প্রশ্নব্যাংক, প্র্যাকটিস ও প্রশ্নপত্র সবই ব্যবহার করতে পারবেন।</p>
      <div class="row" style="justify-content:center">
        <button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button>
        <button class="btn" @click="emitOpenAuth('up')">নতুন অ্যাকাউন্ট</button>
      </div>
    </div>

    <template v-else>
      <div class="view-head">
        <div>
          <h1><i class="fa-solid fa-user"></i> আমার অ্যাকাউন্ট</h1>
          <p class="muted" style="margin:0">{{ AUTH.email() }}</p>
        </div>
        <button class="btn danger" @click="signOut"><i class="fa-solid fa-right-from-bracket"></i> সাইন আউট</button>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div class="card">
          <h3><i class="fa-solid fa-id-card"></i> প্রোফাইল</h3>
          <label class="f">পূর্ণ নাম</label><input v-model="fullName" class="input" />
          <label class="f">বিদ্যালয়</label><input v-model="school" class="input" />
          <label class="f">ভূমিকা</label><input class="input" :value="roleLabel" disabled />
          <div class="row-end mt"><button class="btn primary" @click="saveProfile"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ</button></div>
        </div>
        <div class="card">
          <h3><i class="fa-solid fa-shield-halved"></i> অ্যাক্সেস</h3>
          <ul class="plain" style="padding-inline-start:1.1rem;margin:.4rem 0">
            <li><i class="fa-solid" :class="role === 'admin' ? 'fa-circle-check' : 'fa-circle-xmark'"></i> প্রশ্ন ও উত্তর ব্যবস্থাপনা (ড্যাশবোর্ড)</li>
            <li><i class="fa-solid fa-circle-check"></i> লেসন প্ল্যান তৈরি ও সংরক্ষণ</li>
            <li><i class="fa-solid fa-circle-check"></i> ক্লাস রুটিন, উপস্থিতি, নম্বর ও নোটিশ</li>
            <li><i class="fa-solid fa-circle-check"></i> প্রশ্নপত্র তৈরি ও প্রিন্ট</li>
          </ul>
          <p v-if="role === 'admin'" class="tiny muted">আপনি প্রথম ব্যবহারকারী, তাই অ্যাডমিন। নতুন শিক্ষকদের রোল অ্যাডমিন ড্যাশবোর্ড → ব্যবহারকারী থেকে বদলানো যাবে।</p>
          <p v-else class="tiny muted">প্রশ্ন সম্পাদনার জন্য অ্যাডমিনের অনুমতি দরকার।</p>
          <label class="f">নতুন পাসওয়ার্ড</label>
          <div class="row">
            <input v-model="newPass" class="input" type="password" placeholder="কমপক্ষে ৬ অক্ষর" style="flex:1;min-width:160px" />
            <button class="btn" @click="changePass">পাসওয়ার্ড বদলান</button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
