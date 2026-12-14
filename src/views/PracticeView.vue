<script setup lang="ts">
import { computed, ref } from 'vue';
import { ui, num } from '@/lib/state';
import { DB } from '@/lib/db';
import { TIER, answerHTML, typeLabel, toast } from '@/lib/utils';
import { tierStars } from '@/lib/icons';
import { mastery, subjectMastery, streakDays } from '@/lib/queries';
import { startPractice, openQuestion } from '@/lib/actions';
import { emitQuickPractice } from '@/lib/auth-ui';

const subjectPick = ref('all');
const P = computed(() => ui.practice);
const current = computed(() => P.value.queue[P.value.idx]);

const stats = computed(() => {
  const learned = ui.questions.filter(q => mastery(q.id).level === 2).length;
  const weak = ui.questions.filter(q => mastery(q.id).level === 0 && ui.practiceLog.some(p => p.question_id === q.id)).length;
  return { learned, weak, mastery: subjectMastery('all'), streak: streakDays() };
});

function startSubject() {
  const list = ui.questions.filter(q => subjectPick.value === 'all' || q.subject_id === subjectPick.value).sort(() => Math.random() - 0.5);
  startPractice(list.map(q => q.id), 'subject');
}
function endSession() { ui.practice = { queue: [], idx: 0, revealed: false, mode: 'mixed' }; }
function skip() { P.value.idx = (P.value.idx + 1) % P.value.queue.length; P.value.revealed = false; }
async function grade(g: string) {
  const q = current.value; if (!q) return;
  await DB.logPractice(q.id, g);
  if (P.value.idx + 1 >= P.value.queue.length) { ui.practice = { queue: [], idx: 0, revealed: false, mode: 'mixed' }; toast('সেশন সম্পন্ন!'); }
  else { P.value.idx++; P.value.revealed = false; }
}
async function toggleStar() {
  const q = current.value; if (!q) return;
  await DB.toggleBookmark(q.id);
  // reactivity mirrors ui.bookmarks, so no manual refresh needed
}
const bookmarked = computed(() => !!current.value && ui.bookmarks.some(b => b.question_id === current.value!.id));
const m = computed(() => (current.value ? mastery(current.value.id) : { count: 0, level: 0 }));
</script>

<template>
  <div>
    <template v-if="!P.queue.length">
      <div class="view-head"><h1><i class="fa-solid fa-brain"></i> প্র্যাকটিস</h1></div>
      <div class="card">
        <h3>সেশন শুরু করুন</h3>
        <p class="muted">ফ্ল্যাশকার্ড মোডে প্রশ্ন দেখুন, মনে মনে উত্তর ভাবুন, তারপর নিজেকে গ্রেড দিন।</p>
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
          <button class="btn primary" @click="emitQuickPractice('mixed')"><i class="fa-solid fa-dice"></i> মিশ্র রিভিশন</button>
          <button class="btn" @click="emitQuickPractice('board')"><i class="fa-solid fa-bullseye"></i> বোর্ড প্রশ্ন</button>
          <button class="btn" @click="emitQuickPractice('top')"><i class="fa-solid fa-star"></i> অতি গুরুত্বপূর্ণ</button>
          <button class="btn" @click="emitQuickPractice('weak')"><i class="fa-solid fa-arrow-rotate-left"></i> দুর্বল প্রশ্ন</button>
        </div>
        <div class="row mt">
          <select v-model="subjectPick" class="input" style="width:auto">
            <option value="all">সব বিষয়</option>
            <option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option>
          </select>
          <button class="btn" @click="startSubject">এই বিষয়ে শুরু করুন</button>
        </div>
      </div>
    </template>

    <template v-else-if="current">
      <div class="view-head">
        <div>
          <h1><i class="fa-solid fa-brain"></i> প্র্যাকটিস</h1>
          <p class="muted" style="margin:0">প্রশ্ন {{ num(P.idx + 1) }} / {{ num(P.queue.length) }} · {{ current.subject_name || '' }}</p>
        </div>
        <button class="btn ghost" @click="endSession">সেশন শেষ</button>
      </div>
      <div class="progress mb"><i :style="{ width: Math.round(P.idx / P.queue.length * 100) + '%' }"></i></div>

      <div class="card flashcard">
        <div class="row" style="justify-content:center">
          <span class="badge gray">{{ typeLabel(current) }}</span>
          <span class="stars" :class="(TIER[current.importance_tier] || TIER.normal).cls" v-html="tierStars(current.importance_tier)"></span>
          <span v-if="(current.board_years || []).length" class="badge green">বোর্ড: {{ current.board_years.map(num).join(', ') }}</span>
          <span v-if="m.count" class="badge">আগে {{ num(m.count) }} বার প্র্যাকটিস</span>
        </div>
        <p class="q">{{ current.question_bn }}</p>
        <div v-if="(current.alternatives || []).length" class="alt-box" style="text-align:left">
          <div v-for="(a, i) in current.alternatives" :key="i" class="alt"><span class="badge gold">অথবা</span> {{ a.text }}</div>
        </div>

        <template v-if="P.revealed">
          <div class="p-answer" style="text-align:left">
            <div class="qd-ans-text" v-if="current.answer_bn" v-html="answerHTML(current.answer_bn)"></div>
            <div class="qd-ans-text" v-else>উত্তর এখনো যোগ করা হয়নি।</div>
          </div>
          <div class="grade-row">
            <button class="btn danger" @click="grade('again')"><i class="fa-solid fa-arrow-rotate-left"></i> আবার</button>
            <button class="btn" @click="grade('good')"><i class="fa-solid fa-circle-half-stroke"></i> ভালো</button>
            <button class="btn primary" @click="grade('easy')"><i class="fa-solid fa-check"></i> সহজ</button>
          </div>
        </template>
        <button v-else class="btn primary" style="align-self:center" @click="P.revealed = true"><i class="fa-solid fa-eye"></i> উত্তর দেখুন</button>

        <div class="row" style="justify-content:center">
          <button class="btn sm ghost" @click="skip"><i class="fa-solid fa-forward-step"></i> পরেরটি</button>
          <button class="btn sm ghost" @click="openQuestion(current.id)">বিস্তারিত</button>
          <button class="btn sm ghost" @click="toggleStar"><i class="fa-solid fa-star" :style="{ opacity: bookmarked ? 1 : 0.45 }"></i> {{ bookmarked ? 'সংরক্ষিত' : 'সংরক্ষণ' }}</button>
        </div>
      </div>
    </template>

    <div class="grid stat-grid mt">
      <div class="card stat"><span class="ic"><i class="fa-solid fa-check"></i></span><div class="num">{{ num(stats.learned) }}</div><div class="lbl">শেখা প্রশ্ন</div></div>
      <div class="card stat"><span class="ic"><i class="fa-solid fa-arrow-rotate-left"></i></span><div class="num">{{ num(stats.weak) }}</div><div class="lbl">আবার দরকার</div></div>
      <div class="card stat"><span class="ic"><i class="fa-solid fa-brain"></i></span><div class="num">{{ num(stats.mastery) }}%</div><div class="lbl">সামগ্রিক মাস্টারি</div></div>
      <div class="card stat"><span class="ic"><i class="fa-solid fa-fire"></i></span><div class="num">{{ num(stats.streak) }}</div><div class="lbl">স্ট্রিক (দিন)</div></div>
    </div>
  </div>
</template>
