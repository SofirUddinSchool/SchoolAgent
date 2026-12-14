<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Question } from '@/types';
import { ui, num } from '@/lib/state';
import { DB } from '@/lib/db';
import { highlight, typeLabel, copyText, TIER } from '@/lib/utils';
import { tierStars } from '@/lib/icons';
import { mastery, formatQuestion } from '@/lib/queries';
import { toggleInPaper, startPractice } from '@/lib/actions';
import { useRouter } from 'vue-router';

const router = useRouter();

const props = defineProps<{ q: Question; index?: number }>();

const bookmarked = computed(() => ui.bookmarks.some(b => b.question_id === props.q.id));
const inPaper = computed(() => ui.paper.items.some(it => it.qid === props.q.id));
const m = computed(() => mastery(props.q.id));
const tier = computed(() => TIER[props.q.importance_tier || ''] || TIER.normal);
const starsHtml = computed(() => tierStars(props.q.importance_tier));
const expanded = ref(false);

function openQ() { void router.push({ name: 'question', params: { id: props.q.id } }); }
function practiceOne() {
  startPractice([props.q.id], 'single');
  void router.push({ name: 'practice' });
}
</script>

<template>
  <article class="qcard" :data-qid="q.id">
    <div class="q-head">
      <div class="q-no">{{ num(q.q_no ?? (index ?? 0) + 1) }}</div>
      <div class="q-text" @click="openQ">
        <span v-html="highlight(q.question_bn, ui.filters.query)"></span>
        <div v-if="q.question_en" class="small muted" v-html="highlight(q.question_en, ui.filters.query)"></div>
      </div>
      <button class="icon-btn" :class="{ on: bookmarked }" title="সংরক্ষণ" aria-label="সংরক্ষণ"
              @click.stop="DB.toggleBookmark(q.id)">
        <i class="fa-solid fa-star" :style="{ opacity: bookmarked ? 1 : 0.45 }"></i>
      </button>
    </div>

    <!-- only the useful badges; everything else lives in "আরও" -->
    <div class="q-meta">
      <span class="badge gray">{{ typeLabel(q) }}</span>
      <span v-if="(q.board_years || []).length" class="badge green">বোর্ড: {{ q.board_years.map(num).join(', ') }}</span>
      <span v-else class="stars" :class="tier.cls" :title="tier.label" v-html="starsHtml"></span>
      <span v-if="m.count" class="badge" :class="m.level === 2 ? 'green' : m.level === 0 ? 'gold' : ''">
        <i v-if="m.level === 2" class="fa-solid fa-check"></i>
        <i v-else-if="m.level === 0" class="fa-solid fa-arrow-rotate-left"></i>
        <i v-else class="fa-solid fa-circle-half-stroke"></i>
        {{ m.level === 2 ? 'শেখা' : m.level === 0 ? 'আবার দরকার' : 'চলমান' }}
      </span>
    </div>

    <div v-if="(q.alternatives || []).length && expanded" class="alt-box">
      <div v-for="(a, i) in q.alternatives" :key="i" class="alt">
        <span class="badge gold">অথবা</span> <span v-html="highlight(a.text, ui.filters.query)"></span>
        <span v-if="(a.years || []).length" class="tiny muted">({{ a.years.map(num).join(', ') }})</span>
      </div>
    </div>

    <div class="q-primary-actions">
      <button class="btn sm primary" @click="openQ"><i class="fa-solid fa-eye"></i> উত্তর দেখুন</button>
      <button class="btn sm" :class="{ primary: inPaper }" @click="toggleInPaper(q.id)">
        <i v-if="inPaper" class="fa-solid fa-check"></i><i v-else class="fa-solid fa-circle-plus"></i>
        {{ inPaper ? 'পেপারে আছে' : 'পেপারে যোগ' }}
      </button>
      <button class="icon-btn" :class="{ on: expanded }" title="আরও" aria-label="আরও" :aria-expanded="expanded" @click="expanded = !expanded">
        <i class="fa-solid fa-ellipsis"></i>
      </button>
    </div>

    <div v-if="expanded" class="q-more">
      <button class="btn sm ghost" @click="practiceOne"><i class="fa-solid fa-brain"></i> প্র্যাকটিস</button>
      <button class="btn sm ghost" @click="copyText(formatQuestion(q), 'প্রশ্ন কপি হয়েছে')"><i class="fa-solid fa-copy"></i> কপি</button>
      <span class="tiny muted" style="align-self:center">{{ q.subject_name || '' }} · {{ q.chapter_title || '' }}</span>
      <span v-if="q.is_extra" class="badge gray">অতিরিক্ত</span>
      <span v-if="q.source === 'custom'" class="badge">আমার প্রশ্ন</span>
      <span v-for="t in q.topic_tags || []" :key="t" class="badge gray">#{{ t }}</span>
    </div>
  </article>
</template>
