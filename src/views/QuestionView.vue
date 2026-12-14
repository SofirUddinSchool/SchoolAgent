<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ui, num } from '@/lib/state';
import { DB } from '@/lib/db';
import { qById, formatQuestion, crumbText, mastery } from '@/lib/queries';
import { TIER, answerHTML, copyText, typeLabel, toast, confirmDlg } from '@/lib/utils';
import { tierStars } from '@/lib/icons';
import { startPractice, toggleInPaper } from '@/lib/actions';
import { useRouter } from 'vue-router';
import { emitOpenAuth } from '@/lib/auth-ui';
import { useHead } from '@/lib/head';

const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id || ''));
const q = computed(() => qById(id.value));
const related = computed(() => (q.value
  ? ui.questions.filter(x => x.id !== q.value!.id && x.chapter_id === q.value!.chapter_id).slice(0, 8)
  : []));
const m = computed(() => mastery(id.value));
const tier = computed(() => TIER[q.value?.importance_tier || ''] || TIER.normal);
const ansHtml = computed(() => (q.value?.answer_bn ? answerHTML(q.value.answer_bn) : ''));
const ansEnHtml = computed(() => (q.value?.answer_en ? answerHTML(q.value.answer_en) : ''));

/* Answers are fetched in the browser (the SSR payload has no answers), and
   they may arrive after the route changes while the page is already mounted. */
const answerLoading = ref(false);
async function loadAnswer() {
  if (!q.value) return;
  if (q.value.answer_bn || q.value.answer_en) return;
  answerLoading.value = true;
  try { await DB.fetchAnswer(id.value); } finally { answerLoading.value = false; }
}
watch(id, () => { answerLoading.value = false; void loadAnswer(); });
/* Runs after hydration, so the first client render still matches the SSR HTML. */
onMounted(() => { void loadAnswer(); });
useHead(() => q.value?.id, () => (q.value ? `${q.value.question_bn.slice(0, 60)} · My School` : 'প্রশ্ন · My School'),
  () => (q.value ? q.value.question_bn.slice(0, 150) : ''));
function goBack() {
  if (window.history.length > 1) router.back();
  else void router.push({ name: 'bank' });
}
function practiceOne() {
  startPractice([id.value], 'single');
  void router.push({ name: 'practice' });
}
async function del() {
  if (!await confirmDlg('প্রশ্ন মুছুন?', 'এই প্রশ্ন স্থায়ীভাবে মুছে ফেলা হবে।', 'মুছুন')) return;
  await DB.deleteQuestion(id.value);
  toast('মুছে ফেলা হয়েছে');
  void router.push({ name: 'bank' });
}
</script>

<template>
  <div class="question-page">
    <div class="row mb">
      <button class="btn sm ghost" @click="goBack"><i class="fa-solid fa-arrow-left"></i> ফিরুন</button>
      <span class="tiny muted">{{ q ? crumbText(q) : '' }}</span>
    </div>

    <div v-if="!q" class="card empty">
      <span class="big"><i class="fa-solid fa-magnifying-glass"></i></span>
      <b>প্রশ্নটি পাওয়া যায়নি</b>
      <p class="muted">লিংকটি পুরনো হতে পারে। প্রশ্নব্যাংক থেকে খুঁজে নিন।</p>
      <router-link class="btn primary" :to="{ name: 'bank' }">প্রশ্নব্যাংক</router-link>
    </div>

    <template v-else-if="q">
      <article class="card q-detail-page">
        <div class="qd-tags" style="margin-top:0;opacity:1">
          <span class="badge gray">{{ typeLabel(q) }}</span>
          <span class="badge">{{ q.subject_name || '' }}</span>
          <span v-if="(q.board_years || []).length" class="badge green">বোর্ড: {{ q.board_years.map(num).join(', ') }}</span>
          <span class="stars" :class="tier.cls" v-html="tierStars(q.importance_tier)"></span>
          <span v-if="m.count" class="badge" :class="m.level === 2 ? 'green' : m.level === 0 ? 'gold' : ''">
            {{ m.level === 2 ? 'শেখা' : m.level === 0 ? 'আবার দরকার' : 'চলমান' }}
          </span>
        </div>

        <h1 class="qdp-title">{{ q.question_bn }}</h1>
        <p v-if="q.question_en" class="qd-qen">{{ q.question_en }}</p>

        <div v-if="(q.alternatives || []).length" class="alt-box">
          <div v-for="(a, i) in q.alternatives" :key="i" class="alt">
            <span class="badge gold">অথবা</span> {{ a.text }}
            <span v-if="(a.years || []).length" class="tiny muted">({{ a.years.map(num).join(', ') }})</span>
          </div>
        </div>

        <h2 class="qdp-h"><i class="fa-solid fa-circle-check"></i> উত্তর</h2>
        <div v-if="ansHtml" class="qd-ans-text qdp-answer" v-html="ansHtml"></div>
        <div v-else-if="answerLoading" class="qd-missing"><span class="answer-loader"></span> উত্তর লোড হচ্ছে…</div>
        <div v-else class="qd-missing">
          এই প্রশ্নের উত্তর এখনো যোগ করা হয়নি।
          <button class="link-btn" @click="emitOpenAuth('in')">শিক্ষক হিসেবে যোগ করুন</button>
        </div>
        <div v-if="ansEnHtml" class="qd-ans-text qdp-answer" lang="en" v-html="ansEnHtml"></div>

        <div class="qd-actions">
          <button class="qd-act" :class="{ on: ui.bookmarks.some(b => b.question_id === q!.id) }" @click="DB.toggleBookmark(q!.id)">
            <i class="fa-solid fa-star"></i> {{ ui.bookmarks.some(b => b.question_id === q!.id) ? 'সংরক্ষিত' : 'সংরক্ষণ' }}
          </button>
          <button class="qd-act" :class="{ on: ui.paper.items.some(it => it.qid === q!.id) }" @click="toggleInPaper(q!.id)">
            <i class="fa-solid fa-file-pen"></i> {{ ui.paper.items.some(it => it.qid === q!.id) ? 'পেপারে আছে' : 'পেপারে যোগ' }}
          </button>
          <button class="qd-act" @click="copyText(formatQuestion(q), 'প্রশ্ন ও উত্তর কপি হয়েছে')"><i class="fa-solid fa-copy"></i> কপি</button>
          <button class="qd-act" @click="practiceOne"><i class="fa-solid fa-brain"></i> প্র্যাকটিস</button>
          <button v-if="q.source === 'custom'" class="qd-act danger" @click="del"><i class="fa-solid fa-trash"></i> মুছুন</button>
        </div>
      </article>

      <section v-if="related.length" class="mt">
        <h2>একই অধ্যায়ের আরও প্রশ্ন</h2>
        <div class="related-list">
          <router-link v-for="r in related" :key="r.id" class="card related-item" :to="{ name: 'question', params: { id: r.id } }">
            <span>{{ r.question_bn }}</span>
            <i class="fa-solid fa-arrow-right"></i>
          </router-link>
        </div>
      </section>
    </template>
  </div>
</template>
