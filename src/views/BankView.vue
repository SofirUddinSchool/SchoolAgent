<script setup lang="ts">
import { computed, ref } from 'vue';
import { ui, num } from '@/lib/state';
import { TIER, TYPE, typeLabel } from '@/lib/utils';
import { allYears, filterQuestions, resetFilters, SORTS } from '@/lib/queries';
import QuestionCard from '@/components/QuestionCard.vue';

const filtersOpen = ref(false);
const activeFilterCount = computed(() => {
  const f = ui.filters;
  let n = 0;
  if (f.subjectId !== 'all') n++;
  if (f.chapterId !== 'all') n++;
  if (f.type !== 'all') n++;
  if (f.tier !== 'all') n++;
  if (f.year !== 'all') n++;
  if (f.boardOnly) n++;
  if (f.extraOnly) n++;
  if (f.starredOnly) n++;
  if (f.query) n++;
  return n;
});
const list = computed(() => filterQuestions());
const shownList = computed(() => list.value.slice(0, ui.filters.shown));
const chapters = computed(() => (ui.filters.subjectId === 'all'
  ? ui.chapters
  : ui.chapters.filter(c => c.subject_id === ui.filters.subjectId)));

const typeCounts = computed(() => {
  const out: Record<string, { n: number; nx: number }> = {};
  for (const k of Object.keys(TYPE)) {
    out[k] = {
      n: ui.questions.filter(q => q.base_type === k && !q.is_extra).length,
      nx: ui.questions.filter(q => q.base_type === k && q.is_extra).length,
    };
  }
  return out;
});

const years = computed(() => allYears());
const remaining = computed(() => list.value.length - ui.filters.shown);

function rerender() { ui.filters.shown = 30; }
function toggleFlag(flag: 'boardOnly' | 'extraOnly' | 'starredOnly') { ui.filters[flag] = !ui.filters[flag]; rerender(); }
function clearQuery() { ui.filters.query = ''; rerender(); }
</script>

<template>
  <div>
    <div class="view-head">
      <div>
        <h1><i class="fa-solid fa-book-open"></i> প্রশ্নব্যাংক</h1>
        <p class="muted" style="margin:0">{{ num(list.length) }}টি প্রশ্ন পাওয়া গেছে</p>
      </div>
      <div class="row">
        <button class="btn" :class="{ primary: filtersOpen }" @click="filtersOpen = !filtersOpen">
          <i class="fa-solid fa-sliders"></i> ফিল্টার
          <span v-if="activeFilterCount" class="badge">{{ num(activeFilterCount) }}</span>
          <i class="fa-solid fa-chevron-down chev" :style="{ transform: filtersOpen ? 'rotate(180deg)' : '' }"></i>
        </button>
        <button v-if="activeFilterCount" class="btn ghost" @click="resetFilters()"><i class="fa-solid fa-arrow-rotate-left"></i> রিসেট</button>
      </div>
    </div>

    <div class="card mb">
      <div class="row spread">
        <span class="tiny muted"><i class="fa-solid fa-arrow-down-wide-short"></i> সাজানো: {{ SORTS[ui.filters.sort]?.label }}</span>
        <span v-if="ui.filters.query" class="badge">
          <i class="fa-solid fa-magnifying-glass"></i> “{{ ui.filters.query }}”
          <a href="#" aria-label="মুছুন" @click.prevent="clearQuery"><i class="fa-solid fa-xmark"></i></a>
        </span>
      </div>

      <div class="filter-panel" :class="{ closed: !filtersOpen }">
        <div>
          <span class="f-label">বিষয় ও অধ্যায়</span>
          <div class="filter-grid">
            <select v-model="ui.filters.subjectId" class="input" @change="ui.filters.chapterId = 'all'; rerender()">
              <option value="all">সব বিষয়</option>
              <option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option>
            </select>
            <select v-model="ui.filters.type" class="input" title="প্রশ্নের ধরন" @change="rerender()">
              <option value="all">সব ধরন ({{ num(ui.questions.length) }})</option>
              <template v-for="(v, k) in TYPE" :key="k">
                <option :value="k">{{ v.label }} ({{ num(typeCounts[k].n) }})</option>
                <option v-if="typeCounts[k].nx" :value="'extra:' + k">অতিরিক্ত {{ v.label }} ({{ num(typeCounts[k].nx) }})</option>
              </template>
            </select>
            <select v-model="ui.filters.tier" class="input" @change="rerender()">
              <option value="all">সব গুরুত্ব</option>
              <option v-for="(v, k) in TIER" :key="k" :value="k">{{ v.label }}</option>
            </select>
            <select v-model="ui.filters.year" class="input" @change="rerender()">
              <option value="all">সব সাল</option>
              <option v-for="y in years" :key="y" :value="String(y)">{{ num(y) }}</option>
            </select>
            <select v-model="ui.filters.sort" class="input" @change="rerender()">
              <option v-for="(v, k) in SORTS" :key="k" :value="k">{{ v.label }}</option>
            </select>
          </div>
        </div>
        <div>
          <span class="f-label">ফিল্টার</span>
          <div class="row">
            <button class="chip" :class="{ on: ui.filters.boardOnly }" @click="toggleFlag('boardOnly')"><i class="fa-solid fa-bullseye"></i> শুধু বোর্ড</button>
            <button class="chip" :class="{ on: ui.filters.extraOnly }" @click="toggleFlag('extraOnly')"><i class="fa-solid fa-circle-plus"></i> অতিরিক্ত</button>
            <button class="chip" :class="{ on: ui.filters.starredOnly }" @click="toggleFlag('starredOnly')"><i class="fa-solid fa-star"></i> সংরক্ষিত</button>
          </div>
        </div>
        <div>
          <span class="f-label">অধ্যায়</span>
          <div class="chapter-row">
            <button class="chip" :class="{ on: ui.filters.chapterId === 'all' }" @click="ui.filters.chapterId = 'all'; rerender()">সব অধ্যায়</button>
            <button v-for="c in chapters" :key="c.id" class="chip" :class="{ on: ui.filters.chapterId === c.id }" @click="ui.filters.chapterId = c.id; rerender()">{{ c.title_bn }}</button>
          </div>
        </div>
      </div>
    </div>

    <div class="grid">
      <QuestionCard v-for="(q, i) in shownList" :key="q.id" :q="q" :index="i" />
      <div v-if="!shownList.length" class="card empty">
        <span class="big"><i class="fa-solid fa-magnifying-glass"></i></span>
        <b>কোনো প্রশ্ন পাওয়া যায়নি</b>
        <p class="muted" style="margin:.3rem 0 0">ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।</p>
      </div>
    </div>
    <div v-if="remaining > 0" class="row-end mt">
      <button class="btn" @click="ui.filters.shown += 30">আরও দেখুন ({{ num(remaining) }}টি বাকি)</button>
    </div>
  </div>
</template>
