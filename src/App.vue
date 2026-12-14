<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useRouter } from 'vue-router';
import { ui, num } from '@/lib/state';
import { DB } from '@/lib/db';
import { qById } from '@/lib/queries';
import { AUTH } from '@/lib/auth';
import { AUTH_UI_HANDLE } from '@/lib/auth-ui';
import { LOADER } from '@/lib/loading';
import { RICH_EDITOR } from '@/lib/editor';
import { debounce, esc } from '@/lib/utils';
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
const searchText = ref('');

const mounted = ref(false);
const isHome = computed(() => route.name === 'home');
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
const nav = computed(() => [
  { name: 'home', label: 'হোম', icon: 'fa-house', badge: '' },
  { name: 'bank', label: 'প্রশ্নব্যাংক', icon: 'fa-book-open', badge: num(ui.questions.length) },
  { name: 'practice', label: 'প্র্যাকটিস', icon: 'fa-brain', badge: '' },
  { name: 'builder', label: 'প্রশ্নপত্র', icon: 'fa-file-pen', badge: num(ui.paper.items.length) },
  { name: 'saved', label: 'সংরক্ষিত', icon: 'fa-star', badge: num(ui.bookmarks.length) },
]);
const moreNav = [
  { name: 'insights', label: 'বিশ্লেষণ', icon: 'fa-chart-simple' },
  { name: 'create', label: 'প্রশ্ন তৈরি', icon: 'fa-circle-plus' },
  { name: 'account', label: 'অ্যাকাউন্ট', icon: 'fa-user' },
];
const bottomNav = [
  { name: 'home', label: 'হোম', icon: 'fa-house' },
  { name: 'bank', label: 'ব্যাংক', icon: 'fa-book-open' },
  { name: 'practice', label: 'প্র্যাকটিস', icon: 'fa-brain' },
  { name: 'builder', label: 'প্রশ্নপত্র', icon: 'fa-file-pen' },
  { name: 'saved', label: 'সংরক্ষিত', icon: 'fa-star' },
];
const moreOpen = ref(false);
const isMore = computed(() => ['insights', 'create', 'account'].includes(String(route.name)));
function toggleMore() { moreOpen.value = !moreOpen.value; }
const staffNav = computed(() => [
  { name: 'dashboard', label: 'ড্যাশবোর্ড', icon: 'fa-gauge', adminOnly: true },
  { name: 'questions', label: 'প্রশ্ন ও উত্তর', icon: 'fa-list-check', adminOnly: true },
  { name: 'answers', label: 'উত্তর আপলোড', icon: 'fa-file-import', adminOnly: false },
  { name: 'lessons', label: 'লেসন প্ল্যান', icon: 'fa-book-open-reader', adminOnly: false },
  { name: 'tools', label: 'ক্লাস টুলস', icon: 'fa-chalkboard-user', adminOnly: false },
].filter(s => !s.adminOnly || AUTH.isAdmin()));

const syncBadge = computed(() => {
  if (!DB.online) return { cls: 'off', icon: 'fa-wifi', text: 'অফলাইন' };
  if (ui.remoteError) return { cls: 'err', icon: 'fa-triangle-exclamation', text: 'সার্ভার ত্রুটি' };
  if (ui.queueLen) return { cls: 'pending', icon: 'fa-cloud-arrow-up', text: `সিঙ্ক বাকি (${ui.queueLen})` };
  return { cls: 'ok', icon: 'fa-circle-check', text: 'সিঙ্কড' };
});

const onSearch = debounce(() => {
  ui.filters.query = searchText.value.trim();
  ui.filters.shown = 30;
  if (route.name !== 'bank') void router.push({ name: 'bank' });
}, 250);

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
function openAuth(mode: 'in' | 'up' | 'reset') { ui.authOpen = mode; }

defineExpose({ pickSubject, quickPractice, openAuth });

onMounted(async () => {
  mounted.value = true;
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

watch(() => route.name, () => { RICH_EDITOR.destroyAll(); moreOpen.value = false; ui.sidebarOpen = false; });

onBeforeUnmount(() => { /* listeners are torn down with the app */ });
</script>

<template>
  <LoaderBar />
  <div class="app-shell" :class="{ 'site-mode': isHome }">
    <div v-if="ui.sidebarOpen" class="side-backdrop" @click="ui.sidebarOpen = false"></div>
    <aside class="side" :class="{ open: ui.sidebarOpen }">
      <router-link :to="{ name: 'home' }" class="brand" @click="ui.sidebarOpen = false">
        <div class="logo"><i class="fa-solid fa-graduation-cap"></i></div>
        <div><b>My School</b><span>Subject Question Intelligence</span></div>
      </router-link>
      <nav class="nav">
        <router-link v-for="n in nav" :key="n.name" :to="{ name: n.name }" :class="{ on: ui.route === n.name }" @click="ui.sidebarOpen = false">
          <span class="ic"><i class="fa-solid" :class="n.icon"></i></span> {{ n.label }}
          <span v-if="n.badge" class="cnt">{{ n.badge }}</span>
        </router-link>

        <button class="nav-more" :class="{ open: moreOpen }" :aria-expanded="moreOpen" @click="toggleMore">
          <span class="ic"><i class="fa-solid fa-ellipsis"></i></span> আরও
          <i class="fa-solid fa-chevron-down chev"></i>
        </button>
        <div v-show="moreOpen" class="more-list">
          <router-link v-for="n in moreNav" :key="n.name" :to="{ name: n.name }" :class="{ on: ui.route === n.name }" @click="ui.sidebarOpen = false">
            <span class="ic"><i class="fa-solid" :class="n.icon"></i></span> {{ n.label }}
          </router-link>
        </div>

        <template v-if="AUTH.isTeacher()">
          <div class="nav-sep"></div>
          <span class="nav-label">শিক্ষক এরিয়া</span>
          <router-link v-for="n in staffNav" :key="n.name" :to="{ name: n.name }" :class="{ on: ui.route === n.name }" @click="ui.sidebarOpen = false">
            <span class="ic"><i class="fa-solid" :class="n.icon"></i></span> {{ n.label }}
          </router-link>
        </template>
      </nav>

      <div class="foot">
        <div style="margin-bottom:.5rem">
          <button v-if="AUTH.isSignedIn()" class="acct" title="অ্যাকাউন্ট" @click="go('account')">
            <span class="avatar">{{ esc(AUTH.displayName().trim().charAt(0) || '?') }}</span>
            <span class="acct-meta">
              <b>{{ AUTH.displayName() }}</b>
              <span class="tiny muted">{{ AUTH.isAdmin() ? 'অ্যাডমিন' : 'শিক্ষক' }}</span>
            </span>
            <i class="fa-solid fa-chevron-down"></i>
          </button>
          <button v-else class="btn primary w-full" @click="ui.authOpen = 'in'"><i class="fa-solid fa-right-to-bracket"></i> শিক্ষক সাইন ইন</button>
        </div>
        <div class="row">
          <span class="sync-badge" :class="syncBadge.cls"><i class="fa-solid" :class="syncBadge.icon"></i> {{ syncBadge.text }}</span>
          <button class="btn icon ghost" title="ডার্ক / লাইট মোড" aria-label="থিম" @click="toggleTheme">
            <i class="fa-solid" :class="ui.theme === 'dark' ? 'fa-sun' : 'fa-moon'"></i>
          </button>
          <button class="btn icon ghost" title="সংখ্যা: বাংলা / English" @click="ui.bnNums = !ui.bnNums">{{ ui.bnNums ? '১২৩' : '123' }}</button>
        </div>
        <p v-if="mounted" class="tiny muted" style="margin:.5rem 0 0">ডিভাইস আইডি: <span class="kbd">{{ DB.deviceId.slice(0, 8) }}</span></p>
      </div>
    </aside>

    <main>
      <!-- Public website header on the home page -->
      <header v-if="isHome" class="site-nav">
        <router-link :to="{ name: 'home' }" class="site-brand">
          <span class="logo"><i class="fa-solid fa-graduation-cap"></i></span>
          <span><b>My School</b><small>Subject Question Intelligence</small></span>
        </router-link>
        <nav class="site-links" aria-label="সাইট মেনু">
          <router-link :to="{ name: 'bank' }">প্রশ্নব্যাংক</router-link>
          <router-link :to="{ name: 'practice' }">প্র্যাকটিস</router-link>
          <router-link :to="{ name: 'builder' }">প্রশ্নপত্র</router-link>
          <router-link :to="{ name: 'saved' }">সংরক্ষিত</router-link>
          <router-link :to="{ name: 'insights' }">বিশ্লেষণ</router-link>
        </nav>
        <div class="row site-nav-actions">
          <button class="btn icon ghost" title="ডার্ক / লাইট মোড" aria-label="থিম" @click="toggleTheme">
            <i class="fa-solid" :class="ui.theme === 'dark' ? 'fa-sun' : 'fa-moon'"></i>
          </button>
          <button v-if="AUTH.isSignedIn()" class="btn sm" @click="go('account')"><i class="fa-solid fa-user"></i> {{ AUTH.displayName() }}</button>
          <button v-else class="btn sm primary" @click="ui.authOpen = 'in'"><i class="fa-solid fa-right-to-bracket"></i> শিক্ষক সাইন ইন</button>
        </div>
      </header>

      <!-- App header for the tool pages -->
      <header v-else class="top">
        <button class="btn icon menu-btn" aria-label="মেনু" @click="ui.sidebarOpen = !ui.sidebarOpen"><i class="fa-solid fa-bars"></i></button>
        <router-link :to="{ name: 'home' }" class="top-brand"><i class="fa-solid fa-graduation-cap"></i> <span>My School</span></router-link>
        <div class="search">
          <span class="ic"><i class="fa-solid fa-magnifying-glass"></i></span>
          <input v-model="searchText" class="input" type="search" placeholder="প্রশ্ন খুঁজুন… (বাংলা / English)" autocomplete="off" @input="onSearch" />
        </div>
        <router-link class="btn primary" :to="{ name: 'create' }"><i class="fa-solid fa-circle-plus"></i> <span class="btn-label">প্রশ্ন তৈরি</span></router-link>
      </header>

      <router-view v-slot="{ Component }">
        <component :is="Component" :key="route.name" />
      </router-view>
    </main>
  </div>

  <!-- mobile bottom nav -->
  <nav v-if="!isHome" class="bottom-nav" aria-label="মূল মেনু">
    <router-link v-for="n in bottomNav" :key="n.name" :to="{ name: n.name }" :class="{ on: ui.route === n.name }">
      <i class="fa-solid" :class="n.icon"></i><span>{{ n.label }}</span>
    </router-link>
  </nav>

  <QuestionDetail />
  <QuestionEditorModal />
  <AuthDialog ref="authDlg" />
  <ConfirmHost />
  <ToastHost />
  <PrintSheet />
</template>
