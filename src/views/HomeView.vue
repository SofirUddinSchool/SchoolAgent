<script setup lang="ts">
import { computed } from 'vue';
import { ui, num } from '@/lib/state';
import { subjectMastery, streakDays } from '@/lib/queries';
import { iconName } from '@/lib/icons';
import { emitPickSubject, emitQuickPractice } from '@/lib/auth-ui';
import QuestionCard from '@/components/QuestionCard.vue';

const all = computed(() => ui.questions);
const board = computed(() => all.value.filter(q => q.board_count > 0));
const top = computed(() => [...all.value].sort((a, b) => b.importance_score - a.importance_score).slice(0, 6));
const masteryAll = computed(() => subjectMastery('all'));
const yearRows = computed(() => {
  const byYear: Record<number, number> = {};
  board.value.forEach(q => (q.board_years || []).forEach(y => { byYear[y] = (byYear[y] || 0) + 1; }));
  return Object.entries(byYear).sort((a, b) => Number(b[0]) - Number(a[0])).slice(0, 8).map(([y, c]) => [Number(y), c] as [number, number]);
});
const maxYear = computed(() => Math.max(1, ...yearRows.value.map(r => r[1])));
const greet = computed(() => {
  const h = new Date().getHours();
  return h < 12 ? 'সুপ্রভাত' : h < 18 ? 'শুভ দুপুর' : 'শুভ সন্ধ্যা';
});
const studentCount = (sid: string) => all.value.filter(q => q.subject_id === sid).length;
const boardCount = (sid: string) => all.value.filter(q => q.subject_id === sid && q.board_count > 0).length;
</script>

<template>
  <div>
    <div class="view-head">
      <div>
        <h1>{{ greet }} <i class="fa-solid fa-hand-sparkles" style="color:var(--gold)"></i></h1>
        <p class="muted" style="margin:0">আজ {{ num(ui.practiceLog.length) }}টি প্রশ্ন প্র্যাকটিস করেছেন · স্ট্রিক {{ num(streakDays()) }} দিন</p>
      </div>
      <div class="row">
        <button class="btn" @click="$router.push({ name: 'insights' })"><i class="fa-solid fa-chart-simple"></i> ইনসাইটস</button>
        <button class="btn primary" @click="$router.push({ name: 'bank' })"><i class="fa-solid fa-book-open"></i> ব্যাংক খুলুন</button>
      </div>
    </div>

    <div class="grid stat-grid">
      <div class="card stat"><span class="ic"><i class="fa-solid fa-book-open"></i></span><div class="num">{{ num(all.length) }}</div><div class="lbl">মোট প্রশ্ন</div></div>
      <div class="card stat"><span class="ic"><i class="fa-solid fa-bullseye"></i></span><div class="num">{{ num(board.length) }}</div><div class="lbl">বোর্ড প্রশ্ন</div></div>
      <div class="card stat"><span class="ic"><i class="fa-solid fa-star"></i></span><div class="num">{{ num(all.filter(q => q.importance_tier === 'top').length) }}</div><div class="lbl">অতি গুরুত্বপূর্ণ</div></div>
      <div class="card stat"><span class="ic"><i class="fa-solid fa-brain"></i></span><div class="num">{{ num(masteryAll) }}%</div><div class="lbl">মাস্টারি</div></div>
      <div class="card stat"><span class="ic"><i class="fa-solid fa-fire"></i></span><div class="num">{{ num(streakDays()) }}</div><div class="lbl">দিনের স্ট্রিক</div></div>
    </div>

    <h2>আমার বিষয়সমূহ</h2>
    <div class="grid subj-grid">
      <div v-for="s in ui.subjects" :key="s.id" class="card subj-card" :style="{ '--sc': s.color || '#4f46e5' }" @click="emitPickSubject(s.id)">
        <div class="row spread">
          <span class="big"><i class="fa-solid" :class="`fa-${iconName(s)}`"></i></span>
          <span class="badge">{{ num(studentCount(s.id)) }} প্রশ্ন</span>
        </div>
        <h3>{{ s.name_bn }}</h3>
        <p class="muted small" style="margin:.2rem 0">{{ s.name_en || '' }} · {{ num(boardCount(s.id)) }}টি বোর্ড প্রশ্ন</p>
        <div class="progress"><i :style="{ width: subjectMastery(s.id) + '%' }"></i></div>
        <p class="tiny muted" style="margin:.3rem 0 0">মাস্টারি {{ num(subjectMastery(s.id)) }}%</p>
      </div>
    </div>

    <div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <div class="card">
        <h3><i class="fa-solid fa-chart-line"></i> সালভিত্তিক বোর্ড প্রশ্ন</h3>
        <div class="bars">
          <div v-for="[y, c] in yearRows" :key="y" class="bar-row">
            <span>{{ num(y) }}</span>
            <div class="bar-track"><div class="bar-fill" :style="{ width: Math.round(c / maxYear * 100) + '%' }"></div></div>
            <b>{{ num(c) }}</b>
          </div>
          <p v-if="!yearRows.length" class="muted">তথ্য নেই</p>
        </div>
      </div>
      <div class="card">
        <h3><i class="fa-solid fa-bolt"></i> দ্রুত অ্যাকশন</h3>
        <div class="grid" style="grid-template-columns:1fr 1fr">
          <button class="btn" @click="emitQuickPractice('board')"><i class="fa-solid fa-bullseye"></i> বোর্ড রিভিশন</button>
          <button class="btn" @click="emitQuickPractice('weak')"><i class="fa-solid fa-arrow-rotate-left"></i> দুর্বল প্রশ্ন</button>
          <button class="btn" @click="$router.push({ name: 'builder' })"><i class="fa-solid fa-file-pen"></i> প্রশ্নপত্র তৈরি</button>
          <button class="btn" @click="$router.push({ name: 'create' })"><i class="fa-solid fa-circle-plus"></i> নতুন প্রশ্ন</button>
          <button class="btn" @click="$router.push({ name: 'saved' })"><i class="fa-solid fa-star"></i> সাজেশন তালিকা</button>
          <button class="btn" @click="$router.push({ name: 'insights' })"><i class="fa-solid fa-chart-simple"></i> বিশ্লেষণ</button>
        </div>
      </div>
    </div>

    <h2><i class="fa-solid fa-fire"></i> সবচেয়ে গুরুত্বপূর্ণ প্রশ্ন</h2>
    <div class="grid">
      <QuestionCard v-for="(q, i) in top" :key="q.id" :q="q" :index="i" />
    </div>
  </div>
</template>
