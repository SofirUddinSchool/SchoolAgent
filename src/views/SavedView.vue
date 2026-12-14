<script setup lang="ts">
import { computed } from 'vue';
import { ui, num } from '@/lib/state';
import { download, esc } from '@/lib/utils';
import { qById } from '@/lib/queries';
import { printHTML } from '@/lib/print';
import QuestionCard from '@/components/QuestionCard.vue';

const items = computed(() => ui.bookmarks.map(b => ({ ...b, q: qById(b.question_id) })).filter(x => x.q));

function printSaved() {
  printHTML(`<h1 style="text-align:center">সাজেশন তালিকা</h1>` + items.value.map((x, i) => `<p><b>${num(i + 1)}.</b> ${esc(x.q!.question_bn)}</p>`).join(''));
}
function exportSaved() {
  download('suggestion-list.json', JSON.stringify(items.value.map(x => x.q), null, 2), 'application/json');
}
</script>

<template>
  <div>
    <div class="view-head">
      <div>
        <h1><i class="fa-solid fa-star"></i> সংরক্ষিত / সাজেশন</h1>
        <p class="muted" style="margin:0">{{ num(items.length) }}টি প্রশ্ন আপনার সাজেশন তালিকায়</p>
      </div>
      <div class="row">
        <button class="btn" @click="printSaved"><i class="fa-solid fa-print"></i> সাজেশন প্রিন্ট</button>
        <button class="btn" @click="exportSaved"><i class="fa-solid fa-download"></i> এক্সপোর্ট</button>
      </div>
    </div>
    <div class="grid">
      <QuestionCard v-for="(x, i) in items" :key="x.question_id" :q="x.q!" :index="i" />
      <div v-if="!items.length" class="card empty">
        <span class="big"><i class="fa-solid fa-magnifying-glass"></i></span>
        <b>এখনো কিছু সংরক্ষণ করেননি</b>
        <p class="muted" style="margin:.3rem 0 0">প্রশ্ন কার্ডের তারকা চিহ্নে চাপ দিয়ে সাজেশন তালিকা তৈরি করুন।</p>
      </div>
    </div>
  </div>
</template>
