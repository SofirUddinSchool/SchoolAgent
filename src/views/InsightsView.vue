<script setup lang="ts">
import { computed } from 'vue';
import { ui, num } from '@/lib/state';
import { mastery, subjectMastery } from '@/lib/queries';
import { openQuestion } from '@/lib/actions';
import { useRouter } from 'vue-router';

const router = useRouter();

const all = computed(() => ui.questions);
const board = computed(() => all.value.filter(q => q.board_count > 0));

const yearRows = computed(() => {
  const byYear: Record<number, number> = {};
  board.value.forEach(q => (q.board_years || []).forEach(y => { byYear[y] = (byYear[y] || 0) + 1; }));
  return Object.entries(byYear).sort((a, b) => Number(a[0]) - Number(b[0])).map(([y, c]) => [Number(y), c] as [number, number]);
});
const maxY = computed(() => Math.max(1, ...yearRows.value.map(r => r[1])));

const chStats = computed(() => ui.chapters.map(c => ({
  c,
  n: all.value.filter(q => q.chapter_id === c.id).length,
  b: all.value.filter(q => q.chapter_id === c.id && q.board_count > 0).length,
})));
const maxC = computed(() => Math.max(1, ...chStats.value.map(x => x.n)));

const topTags = computed(() => {
  const tags: Record<string, number> = {};
  all.value.forEach(q => (q.topic_tags || []).forEach(t => { tags[t] = (tags[t] || 0) + 1; }));
  return Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 14);
});
const weak = computed(() => all.value.filter(q => mastery(q.id).level === 0 && ui.practiceLog.some(p => p.question_id === q.id)).slice(0, 8));
const unpracticedTop = computed(() => [...all.value].sort((a, b) => b.importance_score - a.importance_score)
  .filter(q => !ui.practiceLog.some(p => p.question_id === q.id)).slice(0, 8));
const tierCount = (t: string) => all.value.filter(q => q.importance_tier === t).length;
const total = computed(() => Math.max(1, all.value.length));
const masteryPct = computed(() => subjectMastery('all'));

function searchTag(t: string) {
  ui.filters.query = t; ui.filters.shown = 30;
  void router.push({ name: 'bank' });
}
</script>

<template>
  <div>
    <div class="view-head">
      <div>
        <h1><i class="fa-solid fa-chart-simple"></i> ইনসাইটস</h1>
        <p class="muted" style="margin:0">বোর্ড বিশ্লেষণ ও পড়ার স্মার্ট পরামর্শ</p>
      </div>
    </div>

    <div v-if="!all.length" class="card empty mb">
      <span class="big"><i class="fa-solid fa-inbox"></i></span>
      <b>প্রশ্নব্যাংক খালি</b>
      <p class="muted">ইন্টারনেট সংযোগ দিয়ে অ্যাপটি আবার খুলুন অথবা “প্রশ্ন তৈরি” থেকে প্রশ্ন যোগ করুন।</p>
    </div>

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div class="card">
        <h3><i class="fa-solid fa-chart-line"></i> বোর্ড প্রশ্নের সালভিত্তিক ধারা</h3>
        <div class="bars">
          <div v-for="[y, c] in yearRows" :key="y" class="bar-row">
            <span>{{ num(y) }}</span>
            <div class="bar-track"><div class="bar-fill gold" :style="{ width: Math.round(c / maxY * 100) + '%' }"></div></div>
            <b>{{ num(c) }}</b>
          </div>
          <p v-if="!yearRows.length" class="muted">তথ্য নেই</p>
        </div>
      </div>

      <div class="card">
        <h3><i class="fa-solid fa-book-open"></i> অধ্যায়ভিত্তিক কভারেজ</h3>
        <div class="bars">
          <div v-for="x in chStats" :key="x.c.id" class="bar-row">
            <span class="tiny">{{ x.c.title_bn.split(':')[0] }}</span>
            <div class="bar-track"><div class="bar-fill" :style="{ width: Math.round(x.n / maxC * 100) + '%' }"></div></div>
            <b>{{ num(x.n) }}</b>
          </div>
        </div>
        <p class="tiny muted">সংখ্যা = মোট প্রশ্ন · সবুজ বার নয়, নীল বার = কভারেজ</p>
      </div>

      <div class="card">
        <h3><i class="fa-solid fa-bullseye"></i> গুরুত্ব বণ্টন</h3>
        <div class="bars">
          <div class="bar-row"><span>অতি গুরুত্বপূর্ণ</span><div class="bar-track"><div class="bar-fill gold" :style="{ width: Math.round(tierCount('top') / total * 100) + '%' }"></div></div><b>{{ num(tierCount('top')) }}</b></div>
          <div class="bar-row"><span>গুরুত্বপূর্ণ</span><div class="bar-track"><div class="bar-fill" :style="{ width: Math.round(tierCount('high') / total * 100) + '%' }"></div></div><b>{{ num(tierCount('high')) }}</b></div>
          <div class="bar-row"><span>সাধারণ</span><div class="bar-track"><div class="bar-fill green" :style="{ width: Math.round(tierCount('normal') / total * 100) + '%' }"></div></div><b>{{ num(tierCount('normal')) }}</b></div>
        </div>
        <div class="ring-wrap mt">
          <div class="ring" :style="{ background: `conic-gradient(var(--brand) ${masteryPct * 3.6}deg, var(--line) 0)` }">
            <span style="position:relative;z-index:1">{{ num(masteryPct) }}%</span>
          </div>
          <div>
            <b>সামগ্রিক মাস্টারি</b>
            <p class="muted small" style="margin:.2rem 0">প্র্যাকটিস লগ থেকে হিসাব করা হয়। প্রতিদিন প্র্যাকটিস করলে এই সংখ্যা বাড়বে।</p>
          </div>
        </div>
      </div>

      <div class="card">
        <h3><i class="fa-solid fa-tags"></i> জনপ্রিয় টপিক</h3>
        <div class="row">
          <button v-for="[t, c] in topTags" :key="t" class="chip" @click="searchTag(t)">#{{ t }} · {{ num(c) }}</button>
          <p v-if="!topTags.length" class="muted">ট্যাগ নেই</p>
        </div>
      </div>

      <div class="card">
        <h3><i class="fa-solid fa-arrow-rotate-left"></i> আবার পড়ুন (দুর্বল)</h3>
        <div v-for="q in weak" :key="q.id" class="row spread" style="padding:.35rem 0;border-bottom:1px solid var(--line)">
          <span class="small">{{ q.question_bn }}</span>
          <button class="btn sm ghost" @click="openQuestion(q.id)">দেখুন</button>
        </div>
        <p v-if="!weak.length" class="muted small">দুর্বল প্রশ্ন নেই — দারুণ!</p>
      </div>

      <div class="card">
        <h3><i class="fa-solid fa-lightbulb"></i> এখনই পড়ুন (অপ্র্যাকটিসড টপ)</h3>
        <div v-for="q in unpracticedTop" :key="q.id" class="row spread" style="padding:.35rem 0;border-bottom:1px solid var(--line)">
          <span class="small">{{ q.question_bn }}</span>
          <button class="btn sm ghost" @click="openQuestion(q.id)">দেখুন</button>
        </div>
        <p v-if="!unpracticedTop.length" class="muted small">সব টপ প্রশ্ন প্র্যাকটিস করা হয়েছে!</p>
      </div>
    </div>
  </div>
</template>
