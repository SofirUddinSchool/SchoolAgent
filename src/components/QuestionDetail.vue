<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ui, num } from '@/lib/state';
import { DB } from '@/lib/db';
import { TIER, TYPE, answerHTML, confirmDlg, copyText, esc, highlight, typeLabel, toast } from '@/lib/utils';
import { tierStars } from '@/lib/icons';
import { crumbText, formatQuestion, mastery, qById } from '@/lib/queries';
import { closeQuestion, openQuestion, startPractice, toggleInPaper } from '@/lib/actions';
import { useRouter } from 'vue-router';

const router = useRouter();

const q = computed(() => (ui.detailId ? qById(ui.detailId) : undefined));
const related = computed(() =>
  q.value ? ui.questions.filter(x => x.id !== q.value!.id && x.chapter_id === q.value!.chapter_id).slice(0, 6) : []);

const loading = ref(true);
const answerBn = ref<string | null>(null);
const answerEn = ref<string | null>(null);
const error = ref<unknown>(null);

const m = computed(() => (q.value ? mastery(q.value.id) : { count: 0, level: 0 }));

async function load(force = false): Promise<void> {
  const id = q.value?.id;
  if (!id) return;
  loading.value = true; error.value = null;
  try {
    const res = await DB.fetchAnswer(id, force);
    /* fall back to the local copy only when the read failed */
    const local = qById(id);
    if (res.error && (local?.answer_bn || local?.answer_en)) {
      answerBn.value = local?.answer_bn || null;
      answerEn.value = local?.answer_en || null;
      error.value = null;
    } else {
      answerBn.value = res.answer_bn; answerEn.value = res.answer_en; error.value = res.error;
    }
  } catch (e) {
    const local = qById(id);
    if (local?.answer_bn || local?.answer_en) { answerBn.value = local.answer_bn || null; answerEn.value = local.answer_en || null; }
    else error.value = e;
  } finally {
    loading.value = false;
  }
}

watch(() => ui.detailId, id => { if (id) void load(); }, { immediate: true });

function onKey(e: KeyboardEvent) { if (e.key === 'Escape') closeQuestion(); }
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));

const inPaper = computed(() => !!q.value && ui.paper.items.some(it => it.qid === q.value!.id));
const bm = computed(() => !!q.value && DB.isBookmarked(q.value.id));

async function star() {
  if (!q.value) return;
  await DB.toggleBookmark(q.value.id);
}
async function del() {
  const item = q.value; if (!item) return;
  if (!await confirmDlg('প্রশ্ন মুছুন?', 'এই প্রশ্ন স্থায়ীভাবে মুছে ফেলা হবে।', 'মুছুন')) return;
  await DB.deleteQuestion(item.id);
  toast('মুছে ফেলা হয়েছে');
  closeQuestion();
}
function practiceOne() {
  const item = q.value; if (!item) return;
  closeQuestion(); startPractice([item.id], 'single');
  void router.push({ name: 'practice' });
}

const relatedYears = (s: { board_years?: number[] }) =>
  Array.isArray(s.board_years) && s.board_years.length ? `বোর্ড: ${s.board_years.map(y => num(y)).join(', ')}` : '';
</script>

<template>
  <div v-if="q" class="overlay" @click.self="closeQuestion">
    <div class="dialog wide qdetail" role="dialog" aria-modal="true" aria-label="প্রশ্নের বিস্তারিত">
      <div class="qd-top">
        <p class="qd-crumb">{{ crumbText(q) }}</p>
        <button class="qd-x" aria-label="বন্ধ" @click="closeQuestion"><i class="fa-solid fa-xmark"></i></button>
      </div>

      <p class="qd-q" v-html="highlight(q.question_bn, ui.filters.query)"></p>
      <p v-if="q.question_en" class="qd-qen">{{ q.question_en }}</p>

      <div class="qd-tags">
        <span>{{ typeLabel(q) }}</span>
        <span><span class="stars" v-html="tierStars(q.importance_tier)"></span> {{ (TIER[q.importance_tier] || TIER.normal).label }}</span>
        <span v-if="(q.board_years || []).length">বোর্ডে এসেছে {{ num(q.board_count) }} বার: {{ q.board_years.map(num).join(', ') }}</span>
        <span v-else>বোর্ডে এখনো আসেনি</span>
        <span v-if="m.count">{{ num(m.count) }} বার প্র্যাকটিস</span>
      </div>

      <div v-if="(q.alternatives || []).length" class="qd-alts">
        <p v-for="(a, i) in q.alternatives" :key="i">
          <span class="qd-or">অথবা</span> {{ a.text }}
          <span v-if="(a.years || []).length" class="qd-dim">({{ a.years.map(num).join(', ') }})</span>
        </p>
      </div>

      <div class="qd-answer" aria-live="polite" :aria-busy="loading">
        <div v-if="loading" class="qd-loading" role="status"><span class="answer-loader"></span><span>উত্তর আনা হচ্ছে…</span></div>
        <p v-else-if="error" class="qd-missing err">
          <i class="fa-solid fa-triangle-exclamation"></i> উত্তর আনা যায়নি — সার্ভার ত্রুটি।
          <button class="qd-retry" @click="load(true)">আবার চেষ্টা করুন</button>
        </p>
        <p v-else-if="!answerBn && !answerEn" class="qd-missing">
          <i class="fa-solid fa-note-sticky"></i> এই প্রশ্নের উত্তর এখনো যোগ করা হয়নি।
        </p>
        <template v-else>
          <div v-if="answerBn" class="qd-ans-text" v-html="answerHTML(answerBn)"></div>
          <div v-if="answerEn" class="qd-ans-text qd-dim" v-html="answerHTML(answerEn)"></div>
        </template>
      </div>

      <div class="qd-actions">
        <button class="qd-act" :class="{ on: bm }" @click="star"><i class="fa-solid fa-star"></i> {{ bm ? 'সংরক্ষিত' : 'সংরক্ষণ' }}</button>
        <button class="qd-act" :class="{ on: inPaper }" @click="toggleInPaper(q.id)">
          <i class="fa-solid" :class="inPaper ? 'fa-check' : 'fa-circle-plus'"></i> {{ inPaper ? 'পেপারে আছে' : 'পেপারে যোগ' }}
        </button>
        <button class="qd-act" @click="copyText(formatQuestion(q))"><i class="fa-solid fa-copy"></i> কপি</button>
        <button class="qd-act" @click="practiceOne"><i class="fa-solid fa-brain"></i> প্র্যাকটিস</button>
        <button v-if="q.source === 'custom'" class="qd-act danger" @click="del"><i class="fa-solid fa-trash"></i> মুছুন</button>
      </div>

      <div v-if="related.length" class="qd-more">
        <p class="qd-more-h">একই অধ্যায়ের আরও প্রশ্ন</p>
        <button v-for="s in related" :key="s.id" class="qd-more-i" @click="openQuestion(s.id)">
          <span>{{ s.question_bn }}</span><span v-if="relatedYears(s)" class="qd-more-years">{{ relatedYears(s) }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
