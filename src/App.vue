<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useRouter } from 'vue-router';
import { ui } from '@/lib/state';
import { DB } from '@/lib/db';
import { qById } from '@/lib/queries';
import { AUTH } from '@/lib/auth';
import { AUTH_UI_HANDLE } from '@/lib/auth-ui';
import { LOADER } from '@/lib/loading';
import { RICH_EDITOR } from '@/lib/editor';
import { useHead } from '@/lib/head';
import AuthDialog from '@/components/AuthDialog.vue';
import QuestionDetail from '@/components/QuestionDetail.vue';
import QuestionEditorModal from '@/components/QuestionEditorModal.vue';
import ConfirmHost from '@/components/ConfirmHost.vue';
import ToastHost from '@/components/ToastHost.vue';
import LoaderBar from '@/components/LoaderBar.vue';
import PrintSheet from '@/components/PrintSheet.vue';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const route = useRoute();
const authDlg = ref<InstanceType<typeof AuthDialog> | null>(null);
const adminRoutes = ['account', 'dashboard', 'questions', 'answers', 'lessons', 'lesson-new', 'lesson-edit', 'tools', 'create'];
const isAdminArea = computed(() => adminRoutes.includes(String(route.name)));
const needsAdmin = computed(() => isAdminArea.value && route.name !== 'account' && !AUTH.isAdmin());
function pageTitle(): string {
  if (route.name === 'home') return 'My School · Subject Question Intelligence';
  if (route.name === 'question') {
    const q = qById(String(route.params.id || ''));
    return q ? `${q.question_bn.slice(0, 60)} · My School` : 'প্রশ্ন · My School';
  }
  return `${PAGE_TITLES[String(route.name)] || ''} · My School`;
}
useHead(() => [route.name, route.params.id],
  pageTitle,
  () => 'বোর্ড প্রশ্ন, অধ্যায়ভিত্তিক প্রশ্নোত্তর, ফ্ল্যাশকার্ড প্র্যাকটিস ও প্রশ্নপত্র বিল্ডার — সব এক জায়গায়, বিনামূল্যে।');
const PAGE_TITLES: Record<string, string> = {
  bank: 'প্রশ্নব্যাংক', practice: 'প্র্যাকটিস', builder: 'প্রশ্নপত্র বিল্ডার', saved: 'সংরক্ষিত', insights: 'বিশ্লেষণ',
  create: 'প্রশ্ন তৈরি', account: 'অ্যাকাউন্ট', dashboard: 'ড্যাশবোর্ড', questions: 'প্রশ্ন ও উত্তর', answers: 'উত্তর আপলোড',
  lessons: 'লেসন প্ল্যান', 'lesson-new': 'নতুন লেসন প্ল্যান', 'lesson-edit': 'লেসন প্ল্যান', tools: 'ক্লাস টুলস',
  question: 'প্রশ্ন',
};
const publicNav = [
  { name: 'home', label: 'হোম' },
  { name: 'bank', label: 'প্রশ্নব্যাংক' },
  { name: 'practice', label: 'প্র্যাকটিস' },
  { name: 'builder', label: 'প্রশ্নপত্র' },
  { name: 'saved', label: 'সংরক্ষিত' },
  { name: 'insights', label: 'বিশ্লেষণ' },
];
const adminNav = [
  { name: 'dashboard', label: 'ড্যাশবোর্ড' },
  { name: 'questions', label: 'প্রশ্ন ও উত্তর' },
  { name: 'answers', label: 'উত্তর আপলোড' },
  { name: 'create', label: 'প্রশ্ন তৈরি' },
  { name: 'lessons', label: 'লেসন প্ল্যান' },
  { name: 'tools', label: 'ক্লাস টুলস' },
  { name: 'account', label: 'অ্যাকাউন্ট' },
];

function toggleTheme() {
  ui.theme = ui.theme === 'dark' ? 'light' : 'dark';
  RICH_EDITOR.syncTheme();
}

function pickSubject(id: string) {
  ui.filters.subjectId = id; ui.filters.chapterId = 'all'; ui.filters.shown = 30;
  go('bank');
}
function quickPractice(mode: string) {
  import('@/lib/actions').then(a => { a.startPractice(null, mode); go('practice'); });
}
function openAuth(mode: 'in' | 'reset') { ui.authOpen = mode; }

defineExpose({ pickSubject, quickPractice, openAuth });

onMounted(async () => {
  window.addEventListener('ms:pick-subject', (e: any) => pickSubject(e.detail));
  window.addEventListener('ms:quick-practice', (e: any) => quickPractice(e.detail));
  window.addEventListener('ms:open-auth', (e: any) => openAuth(e.detail || 'in'));

  try { await AUTH.restore(); } catch (e) { console.warn('auth restore failed', e); }
  await AUTH_UI_HANDLE(authDlg.value).catch(() => {});

  /* After hydration the questions are already in ui (SSR-prefetched). Only
     fetch the full rows (including answers) + user data in the browser. */
  const bank = DB.loadBank().catch(() => null);
  LOADER.track(bank, 'প্রশ্নব্যাংক লোড হচ্ছে…').catch(() => {});
  LOADER.track(DB.loadUserData(), 'আপনার ডেটা আনা হচ্ছে…').catch(() => {});
  void DB.flushQueue();
  ui.ready = true;
});

watch(() => route.name, () => { RICH_EDITOR.destroyAll(); ui.sidebarOpen = false; });

onBeforeUnmount(() => { /* listeners are torn down with the app */ });
</script>

<template>
  <LoaderBar />
  <div class="app-shell site-mode" :class="{ 'admin-mode': isAdminArea }">
    <main>
      <header class="site-nav" :class="{ 'admin-header': isAdminArea }">
        <router-link :to="{ name: isAdminArea && AUTH.isAdmin() ? 'dashboard' : 'home' }" class="site-brand">
          <span class="logo"><i class="fa-solid fa-graduation-cap"></i></span>
          <span><b>My School<span v-if="isAdminArea" class="brand-admin"> Admin</span></b><small>{{ isAdminArea ? 'Management workspace' : 'শেখা হোক আরও সহজ' }}</small></span>
        </router-link>
        <nav v-if="!isAdminArea" class="site-links" aria-label="সাইট মেনু">
          <router-link v-for="item in publicNav" :key="item.name" :to="{ name: item.name }" :class="{ 'exact-home': item.name === 'home' }">{{ item.label }}</router-link>
        </nav>
        <nav v-else-if="AUTH.isAdmin()" class="site-links admin-links" aria-label="অ্যাডমিন মেনু">
          <router-link v-for="item in adminNav" :key="item.name" :to="{ name: item.name }">{{ item.label }}</router-link>
        </nav>
        <div class="row site-nav-actions">
          <router-link v-if="isAdminArea" class="btn sm public-link" :to="{ name: 'home' }"><i class="fa-solid fa-arrow-up-right-from-square"></i> <span>পাবলিক সাইট</span></router-link>
          <button class="btn icon ghost" title="ডার্ক / লাইট মোড" aria-label="থিম" @click="toggleTheme"><i class="fa-solid" :class="ui.theme === 'dark' ? 'fa-sun' : 'fa-moon'"></i></button>
        </div>
      </header>

      <div v-if="needsAdmin" class="card empty admin-gate">
        <span class="big"><i class="fa-solid fa-lock"></i></span>
        <b>এই ওয়ার্কস্পেস শুধু অ্যাডমিনের জন্য</b>
        <p class="muted">চালিয়ে যেতে অ্যাডমিন অ্যাকাউন্টে সাইন ইন করুন।</p>
        <router-link class="btn primary" :to="{ name: 'account' }">অ্যাডমিন সাইন ইন</router-link>
      </div>
      <router-view v-else v-slot="{ Component }">
        <component :is="Component" :key="route.name" />
      </router-view>
    </main>
  </div>

  <QuestionDetail />
  <QuestionEditorModal />
  <AuthDialog ref="authDlg" />
  <ConfirmHost />
  <ToastHost />
  <PrintSheet />
</template>
