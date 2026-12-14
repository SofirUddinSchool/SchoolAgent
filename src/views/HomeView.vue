<script setup lang="ts">
import { computed, ref } from 'vue';
import { ui, num } from '@/lib/state';
import { subjectMastery, streakDays, qById } from '@/lib/queries';
import { iconName } from '@/lib/icons';
import { emitPickSubject } from '@/lib/auth-ui';
import { startPractice } from '@/lib/actions';
import { answerHTML } from '@/lib/utils';
import { useRouter } from 'vue-router';

const router = useRouter();

const all = computed(() => ui.questions);
const board = computed(() => all.value.filter(q => q.board_count > 0));
const top = computed(() => [...all.value].sort((a, b) => b.importance_score - a.importance_score).slice(0, 8));
const learning = computed(() => all.value.length ? Math.round(all.value.filter(q => {
  const cnt = ui.practiceLog.filter(p => p.question_id === q.id).length;
  return cnt > 0;
}).length / all.value.length * 100) : 0);
const masteryAll = computed(() => subjectMastery('all'));
const subjects = computed(() => ui.subjects.map(s => ({
  ...s,
  count: all.value.filter(q => q.subject_id === s.id).length,
  boardCount: all.value.filter(q => q.subject_id === s.id && q.board_count > 0).length,
  mastery: subjectMastery(s.id),
})));
const boardCount = computed(() => board.value.length);
const topCount = computed(() => all.value.filter(q => q.importance_tier === 'top').length);

/* Featured question of the day: deterministic by date so SSR and the browser agree. */
const featured = computed(() => {
  if (!all.value.length) return null;
  /* UTC date so the server render and the browser hydration pick the same question. */
  const d = new Date();
  const seed = d.getUTCFullYear() * 372 + (d.getUTCMonth() + 1) * 31 + d.getUTCDate();
  return all.value[seed % all.value.length];
});
const featuredAnswer = computed(() => {
  const q = featured.value;
  if (!q) return '';
  const raw = q.answer_bn || '';
  if (!raw) return '';
  return answerHTML(raw);
});

const query = ref('');
function search() {
  ui.filters.query = query.value.trim();
  ui.filters.shown = 30;
  void router.push({ name: 'bank' });
}
function startDaily() {
  startPractice(null, 'mixed');
  void router.push({ name: 'practice' });
}
function openFeatured() { if (featured.value) void router.push({ name: 'question', params: { id: featured.value.id } }); }
</script>

<template>
  <div class="site-home">
    <!-- Hero -->
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-copy">
          <span class="hero-pill"><i class="fa-solid fa-graduation-cap"></i> My School · {{ ui.questions.length ? num(ui.questions.length) : '৭২৭' }}+ প্রশ্ন</span>
          <h1>শিখুন নিজের গতিতে,<br /><span class="hl">প্রস্তুত হোন আত্মবিশ্বাসে।</span></h1>
          <p class="hero-sub">বোর্ড প্রশ্ন, অধ্যায়ভিত্তিক প্রশ্নোত্তর, ফ্ল্যাশকার্ড প্র্যাকটিস আর প্রশ্নপত্র বিল্ডার — সব এক জায়গায়। কোনো লগইন ছাড়াই পড়া শুরু করুন।</p>
          <div class="hero-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input v-model="query" type="search" placeholder="প্রশ্ন খুঁজুন… যেমন: সেন্সর, মোটর, IoT" autocomplete="off" @keydown.enter="search" />
            <button class="btn primary" @click="search">খুঁজুন</button>
          </div>
          <div class="hero-actions">
            <router-link class="btn primary" :to="{ name: 'bank' }"><i class="fa-solid fa-book-open"></i> প্রশ্নব্যাংক দেখুন</router-link>
            <button class="btn" @click="startDaily"><i class="fa-solid fa-brain"></i> আজকের প্র্যাকটিস</button>
          </div>
        </div>
        <div class="hero-card">
          <div class="row spread" style="margin-bottom:.6rem">
            <b><i class="fa-solid fa-fire" style="color:var(--gold)"></i> আজকের প্রশ্ন</b>
            <span class="badge">প্রতিদিন নতুন</span>
          </div>
          <template v-if="featured">
            <p class="featured-q" @click="openFeatured">{{ featured.question_bn }}</p>
            <div v-if="featuredAnswer" class="featured-a" v-html="featuredAnswer"></div>
            <p v-else class="muted small">প্রশ্নে চাপ দিলে সম্পূর্ণ উত্তর দেখতে পাবেন।</p>
            <div class="row mt">
              <button class="btn sm primary" @click="openFeatured"><i class="fa-solid fa-eye"></i> পুরো উত্তর দেখুন</button>
              <button class="btn sm" @click="startDaily"><i class="fa-solid fa-brain"></i> প্র্যাকটিস</button>
            </div>
          </template>
          <p v-else class="muted small">প্রশ্নব্যাংক লোড হচ্ছে…</p>
        </div>
      </div>
    </section>

    <!-- Stats strip -->
    <section class="strip">
      <div class="strip-item"><b>{{ num(all.length) }}</b><span>মোট প্রশ্ন</span></div>
      <div class="strip-item"><b>{{ num(boardCount) }}</b><span>বোর্ড প্রশ্ন</span></div>
      <div class="strip-item"><b>{{ num(topCount) }}</b><span>অতি গুরুত্বপূর্ণ</span></div>
      <div class="strip-item"><b>{{ num(masteryAll) }}%</b><span>আপনার অগ্রগতি</span></div>
      <div class="strip-item"><b>{{ num(streakDays()) }}</b><span>দিনের স্ট্রিক</span></div>
    </section>

    <!-- Subjects -->
    <section class="section">
      <div class="section-head">
        <div>
          <h2>বিষয় অনুযায়ী পড়ুন</h2>
          <p class="muted" style="margin:0">আপনার বিষয় বেছে নিন — অধ্যায় ও প্রশ্নোত্তর সাজানো আছে</p>
        </div>
        <router-link class="btn ghost sm" :to="{ name: 'bank' }">সব প্রশ্ন <i class="fa-solid fa-arrow-right"></i></router-link>
      </div>
      <div class="grid subj-grid">
        <button v-for="s in subjects" :key="s.id" class="card subj-card site" :style="{ '--sc': s.color || '#4f46e5' }" @click="emitPickSubject(s.id)">
          <div class="row spread">
            <span class="big"><i class="fa-solid" :class="`fa-${iconName(s)}`"></i></span>
            <span class="badge">{{ num(s.count) }} প্রশ্ন</span>
          </div>
          <h3>{{ s.name_bn }}</h3>
          <p class="muted small" style="margin:.2rem 0">{{ s.name_en || '' }} · {{ num(s.boardCount) }}টি বোর্ড প্রশ্ন</p>
          <div class="progress"><i :style="{ width: s.mastery + '%' }"></i></div>
          <p class="tiny muted" style="margin:.3rem 0 0">আপনার অগ্রগতি {{ num(s.mastery) }}%</p>
        </button>
      </div>
    </section>

    <section class="study-hub section">
      <div class="section-head"><div><span class="section-kicker">YOUR STUDY SPACE</span><h2>আপনার পড়াশোনা, আপনার মতো</h2><p class="muted">অনুশীলন করুন, পছন্দের প্রশ্ন রাখুন এবং নিজের অগ্রগতি দেখুন।</p></div></div>
      <div class="study-hub-grid">
        <button class="study-tile study-tile-indigo" @click="startDaily"><span class="study-icon"><i class="fa-solid fa-brain"></i></span><span><b>নিজেকে যাচাই করুন</b><small>ফ্ল্যাশকার্ডে প্রতিদিন একটু করে প্র্যাকটিস</small><strong>প্র্যাকটিস শুরু →</strong></span></button>
        <router-link class="study-tile study-tile-mint" :to="{ name: 'saved' }"><span class="study-icon"><i class="fa-solid fa-bookmark"></i></span><span><b>পছন্দের প্রশ্ন</b><small>গুরুত্বপূর্ণ প্রশ্ন সংরক্ষণ করুন পরে পড়ার জন্য</small><strong>সংরক্ষিত দেখুন →</strong></span></router-link>
        <router-link class="study-tile study-tile-peach" :to="{ name: 'insights' }"><span class="study-icon"><i class="fa-solid fa-chart-line"></i></span><span><b>অগ্রগতি দেখুন</b><small>আপনার অনুশীলনের হিসাব এক জায়গায়</small><strong>বিশ্লেষণ দেখুন →</strong></span></router-link>
      </div>
      <p class="study-note"><i class="fa-solid fa-circle-info"></i> আপনার প্র্যাকটিস ও সংরক্ষিত প্রশ্ন এই ডিভাইসে রাখা হয়।</p>
    </section>

    <!-- How it works / study features -->
    <section class="section">
      <div class="section-head">
        <div>
          <h2>কীভাবে পড়বেন</h2>
          <p class="muted" style="margin:0">তিনটি সহজ ধাপে পরীক্ষার প্রস্তুতি</p>
        </div>
      </div>
      <div class="steps-grid">
        <div class="card step-card">
          <span class="step-no">১</span>
          <h3><i class="fa-solid fa-book-open"></i> প্রশ্ন ও উত্তর পড়ুন</h3>
          <p class="muted small">বিষয় বা অধ্যায় বেছে নিন, প্রশ্নে চাপ দিলে সম্পূর্ণ উত্তর (ছবি, তালিকা, টেবিলসহ) দেখতে পাবেন।</p>
          <router-link class="btn sm" :to="{ name: 'bank' }">প্রশ্ন খুলুন</router-link>
        </div>
        <div class="card step-card">
          <span class="step-no">২</span>
          <h3><i class="fa-solid fa-brain"></i> ফ্ল্যাশকার্ডে প্র্যাকটিস</h3>
          <p class="muted small">প্রশ্ন দেখে মনে মনে উত্তর ভাবুন, তারপর নিজেকে গ্রেড দিন। দুর্বল প্রশ্নগুলো আবার সামনে আসবে।</p>
          <button class="btn sm" @click="startDaily">প্র্যাকটিস শুরু</button>
        </div>
        <div class="card step-card">
          <span class="step-no">৩</span>
          <h3><i class="fa-solid fa-file-pen"></i> নিজের প্রশ্নপত্র বানান</h3>
          <p class="muted small">প্রশ্নে “পেপারে যোগ” চাপুন, নম্বর ঠিক করুন, তারপর প্রিন্ট বা PDF নিন — বিদ্যালয়ের নাম-সহ।</p>
          <router-link class="btn sm" :to="{ name: 'builder' }">প্রশ্নপত্র খুলুন</router-link>
        </div>
      </div>
    </section>

    <!-- Top questions -->
    <section class="section">
      <div class="section-head">
        <div>
          <h2><i class="fa-solid fa-fire" style="color:var(--gold)"></i> সবচেয়ে গুরুত্বপূর্ণ প্রশ্ন</h2>
          <p class="muted" style="margin:0">বোর্ডে সবচেয়ে বেশি আসা প্রশ্নগুলো — প্রশ্নে চাপ দিলে উত্তর দেখা যাবে</p>
        </div>
        <router-link class="btn ghost sm" :to="{ name: 'bank' }">সব দেখুন <i class="fa-solid fa-arrow-right"></i></router-link>
      </div>
      <div class="top-q-grid">
        <router-link v-for="q in top" :key="q.id" class="card topq" :to="{ name: 'question', params: { id: q.id } }">
          <span class="badge gray">{{ q.subject_name || '' }}</span>
          <span class="topq-text">{{ q.question_bn }}</span>
          <span class="tiny muted">
            <i class="fa-solid fa-bullseye"></i>
            <template v-if="(q.board_years || []).length">বোর্ড: {{ q.board_years.map(num).join(', ') }}</template>
            <template v-else>{{ q.chapter_title || '' }}</template>
          </span>
        </router-link>
      </div>
    </section>

    <!-- CTA -->
    <section class="cta-band">
      <div>
        <h2>আজই পড়া শুরু করুন</h2>
        <p>পড়তে কোনো রেজিস্ট্রেশন লাগবে না। প্রশ্ন ও উত্তর দেখে আপনার প্রস্তুতি শুরু করুন।</p>
      </div>
      <div class="row">
        <button class="btn" @click="startDaily"><i class="fa-solid fa-brain"></i> প্র্যাকটিস শুরু করুন</button>
      </div>
    </section>
  </div>
</template>
