<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { num } from '@/lib/state';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { timeAgo, toast, esc } from '@/lib/utils';
import { subj } from '@/lib/queries';
import { emitOpenAuth } from '@/lib/auth-ui';
import SkeletonView from '@/components/SkeletonView.vue';
import { useRouter } from 'vue-router';
import { printHTML } from '@/lib/print';

const gate = computed(() => (!AUTH.isSignedIn() ? 'signin' : !AUTH.isTeacher() ? 'role' : ''));
const loading = ref(true);
const error = ref('');
const list = ref<any[]>([]);

async function load() {
  if (gate.value || !sb) return;
  loading.value = true; error.value = '';
  const done = LOADER.start('লেসন প্ল্যান লোড হচ্ছে…');
  try {
    const { data, error: err } = await sb.from('lesson_plans').select('*').order('updated_at', { ascending: false });
    if (err) throw err;
    list.value = data || [];
  } catch (e: any) { error.value = e?.message || 'লোড ব্যর্থ'; }
  finally { done(); loading.value = false; }
}
onMounted(load);
watch(gate, g => { if (!g) void load(); });

const statusLabel = (s: string) => s === 'ready' ? 'প্রস্তুত' : s === 'taught' ? 'পড়ানো হয়েছে' : 'খসড়া';
const statusCls = (s: string) => s === 'ready' ? 'green' : s === 'taught' ? '' : 'gray';

function printLesson(l: any) {
  if (!l || !l.title) { toast('আগে সংরক্ষণ করুন', 'err'); return; }
  const L = { objectives: l.objectives || [], materials: l.materials || [], stages: l.stages || [], ...l };
  const totalMin = L.stages.reduce((a: number, s: any) => a + (+s.minutes || 0), 0);
  printHTML(`
    <div class="print-head">
      <h1>${esc(L.title)}</h1>
      <p><b>বিষয়:</b> ${esc(subj(L.subject_id)?.name_bn || '')} &nbsp;|&nbsp;
         <b>শ্রেণি:</b> ${esc(L.class_name || '')} &nbsp;|&nbsp;
         <b>সময়:</b> ${num(L.duration_min || 45)} মিনিট</p>
    </div>
    ${L.objectives.length ? `<h3>শিখনফল</h3><ol>${L.objectives.map((o: string) => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}
    ${L.materials.length ? `<h3>উপকরণ</h3><p>${L.materials.map(esc).join(' · ')}</p>` : ''}
    <h3>পাঠ পরিকল্পনা</h3>
    <table class="print-table"><thead><tr><th>ধাপ</th><th>সময়</th><th>শিক্ষকের কাজ</th><th>শিক্ষার্থীর কাজ</th></tr></thead>
    <tbody>${L.stages.map((s: any) => `<tr><td>${esc(s.name)}</td><td>${num(s.minutes)} মিনিট</td>
      <td>${esc(s.teacher || '')}</td><td>${esc(s.student || '')}</td></tr>`).join('')}
      <tr><td><b>মোট</b></td><td><b>${num(totalMin)} মিনিট</b></td><td colspan="2"></td></tr></tbody></table>
    ${L.stages.some((s: any) => (s.questions || []).length) ? `<h3>প্রশ্ন</h3>${L.stages.filter((s: any) => (s.questions || []).length).map((s: any) =>
      `<p><b>${esc(s.name)}</b></p><ol>${s.questions.map((id: string) => qText(id)).filter(Boolean).map((t: string) => `<li>${esc(t)}</li>`).join('')}</ol>`).join('')}` : ''}
    ${L.homework ? `<h3>বাড়ির কাজ</h3><p>${esc(L.homework)}</p>` : ''}
    <p class="tiny" style="margin-top:18px">My School · Teacher Assistant দিয়ে তৈরি</p>`);
}
import { ui } from '@/lib/state';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };
const qText = (id: string) => ui.questions.find(q => q.id === id)?.question_bn || '';
</script>

<template>
  <div>
    <div v-if="gate === 'signin'" class="card empty">
      <span class="big"><i class="fa-solid fa-lock"></i></span>
      <b>এই অংশটি শিক্ষকদের জন্য</b>
      <p class="muted">লেসন প্ল্যান দেখতে ও তৈরি করতে সাইন ইন করুন।</p>
      <div class="row" style="justify-content:center"><button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button><button class="btn" @click="emitOpenAuth('up')">অ্যাকাউন্ট খুলুন</button></div>
    </div>
    <div v-else-if="gate === 'role'" class="card empty">
      <span class="big"><i class="fa-solid fa-circle-xmark"></i></span>
      <b>শিক্ষক অ্যাক্সেস দরকার</b>
      <p class="muted">আপনার অ্যাকাউন্টের ভূমিকা: <b>{{ AUTH.profile?.role || 'student' }}</b></p>
      <button class="btn" @click="go('account')">অ্যাকাউন্ট দেখুন</button>
    </div>

    <template v-else>
      <div class="view-head">
        <div>
          <h1><i class="fa-solid fa-book-open-reader"></i> লেসন প্ল্যান</h1>
          <p class="muted" style="margin:0">{{ num(list.length) }}টি প্ল্যান · পাঠ পরিকল্পনা তৈরি করুন, প্রিন্ট করুন</p>
        </div>
        <div class="row">
          <button class="btn" @click="go('dashboard')"><i class="fa-solid fa-arrow-left"></i> ড্যাশবোর্ড</button>
          <button class="btn primary" @click="router.push({ name: 'lesson-new' })"><i class="fa-solid fa-circle-plus"></i> নতুন লেসন প্ল্যান</button>
        </div>
      </div>

      <SkeletonView v-if="loading" :n="3" />
      <div v-else-if="error" class="card empty"><b>লোড ব্যর্থ</b><p class="muted">{{ error }}</p><button class="btn" @click="load">আবার চেষ্টা করুন</button></div>
      <template v-else>
        <div v-if="list.length" class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">
          <div v-for="l in list" :key="l.id" class="card lesson-card">
            <div class="row spread">
              <span class="badge" :class="statusCls(l.status)">{{ statusLabel(l.status) }}</span>
              <span class="tiny muted">{{ timeAgo(l.updated_at) }}</span>
            </div>
            <h3 style="margin:.5rem 0 .2rem">{{ l.title }}</h3>
            <p class="small muted" style="margin:0">{{ subj(l.subject_id)?.name_bn || '—' }} · {{ l.class_name || 'শ্রেণি নেই' }} · {{ num(l.duration_min || 45) }} মিনিট</p>
            <p class="tiny muted" style="margin:.4rem 0"><i class="fa-solid fa-bullseye"></i> {{ num((l.objectives || []).length) }}টি উদ্দেশ্য · {{ num((l.stages || []).length) }}টি ধাপ</p>
            <div class="row">
              <button class="btn sm" @click="router.push({ name: 'lesson-edit', params: { id: l.id } })"><i class="fa-solid fa-pen"></i> খুলুন</button>
              <button class="btn sm ghost" @click="printLesson(l)"><i class="fa-solid fa-print"></i> প্রিন্ট</button>
            </div>
          </div>
        </div>
        <div v-else class="card empty">
          <span class="big"><i class="fa-solid fa-book-open-reader"></i></span>
          <b>এখনো কোনো লেসন প্ল্যান নেই</b>
          <p class="muted">প্রশ্নব্যাংক থেকে প্রশ্ন বেছে নিয়ে কয়েক ক্লিকে পাঠ পরিকল্পনা তৈরি করুন।</p>
          <button class="btn primary" @click="router.push({ name: 'lesson-new' })">শুরু করুন</button>
        </div>
      </template>
    </template>
  </div>
</template>
