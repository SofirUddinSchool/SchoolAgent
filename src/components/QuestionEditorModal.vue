<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ui } from '@/lib/state';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { TIER, TYPE, confirmDlg, toast, uid, answerHTML, esc, typeLabel } from '@/lib/utils';
import { closeEditor } from '@/lib/actions';
import { DB } from '@/lib/db';
import RichEditor from '@/components/RichEditor.vue';
import { IMAGE_HOST } from '@/lib/images';

const id = computed(() => (ui.editorId === undefined ? null : ui.editorId));
const open = computed(() => ui.editorId !== undefined);
const isNew = computed(() => !id.value);

const form = ref({
  subject_id: '', chapter_id: '', base_type: 'very_short', status: 'draft',
  question_bn: '', question_en: '', answer_bn: '', answer_en: '',
  board_years: '', importance_tier: 'normal', topic_tags: '', alternatives: '',
});
const chapters = computed(() => ui.chapters.filter(c => c.subject_id === form.value.subject_id));
const loading = ref(false);
const editorRef = ref<InstanceType<typeof RichEditor> | null>(null);

function resetForm(row: any) {
  form.value = {
    subject_id: row.subject_id || ui.subjects[0]?.id || 'trade-1',
    chapter_id: row.chapter_id || '',
    base_type: row.base_type || 'very_short',
    status: row.status || 'draft',
    question_bn: row.question_bn || '',
    question_en: row.question_en || '',
    answer_bn: row.answer_bn || '',
    answer_en: row.answer_en || '',
    board_years: (row.board_years || []).join(', '),
    importance_tier: row.importance_tier || 'normal',
    topic_tags: (row.topic_tags || []).join(', '),
    alternatives: (row.alternatives || []).map((a: any) => a.text).join('\n'),
  };
}

watch(() => ui.editorId, async v => {
  if (v === undefined) return;
  loading.value = true;
  let row: any = null;
  if (v) {
    const done = LOADER.start('প্রশ্ন আনা হচ্ছে…');
    try {
      if (sb) { const { data } = await sb.from('questions').select('*').eq('id', v).maybeSingle(); row = data; }
    } catch { /* ignore */ }
    done();
  }
  resetForm(row || {
    id: '', subject_id: ui.subjects[0]?.id || 'trade-1', chapter_id: '', chapter_num: 1,
    base_type: 'very_short', section: 'অতি সংক্ষিপ্ত প্রশ্নোত্তর', q_no: 1,
    question_bn: '', question_en: '', answer_bn: '', answer_en: '',
    alternatives: [], board_years: [], importance_tier: 'normal', importance_score: 0,
    topic_tags: [], status: 'draft', source: 'custom', is_extra: false,
  });
  loading.value = false;
}, { immediate: true });

async function save(): Promise<void> {
  const f = form.value;
  const qbn = f.question_bn.trim();
  if (!qbn) return toast('প্রশ্ন লিখুন', 'err');
  if (!sb) return toast('Supabase ক্লায়েন্ট লোড হয়নি', 'err');
  const years = f.board_years.split(',').map(x => parseInt(x.trim())).filter(Number.isFinite);
  const chapter = ui.chapters.find(c => c.id === f.chapter_id);
  const payload: any = {
    subject_id: f.subject_id,
    chapter_id: f.chapter_id || null,
    chapter_num: chapter?.chapter_num || 1,
    base_type: f.base_type,
    section: TYPE[f.base_type]?.label || 'সাধারণ',
    status: f.status,
    question_bn: qbn,
    question_en: f.question_en.trim() || null,
    answer_bn: editorRef.value ? editorRef.value.getAnswerHTML() : (f.answer_bn.trim() ? answerHTML(f.answer_bn) : null),
    answer_en: f.answer_en.trim() || null,
    board_years: years, board_count: years.length,
    importance_tier: f.importance_tier,
    topic_tags: f.topic_tags.split(',').map(x => x.trim()).filter(Boolean),
    alternatives: f.alternatives.split('\n').map(x => x.trim()).filter(Boolean).map((text: string) => ({ text, years: [] })),
    answer_updated_at: new Date().toISOString(),
    reviewed_by: AUTH.user?.id, reviewed_at: new Date().toISOString(),
  };
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try {
    if (id.value) {
      const { error } = await sb.from('questions').update(payload).eq('id', id.value);
      if (error) throw error;
    } else {
      payload.id = 'c-' + uid(); payload.source = 'custom'; payload.q_no = 999;
      const { error } = await sb.from('questions').insert(payload);
      if (error) throw error;
    }
    done(); closeEditor(); toast('সংরক্ষিত', 'ok');
    DB.refreshBank().catch(() => {});
  } catch (e: any) { done(); toast(e?.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
}

async function del(): Promise<void> {
  if (!id.value || !sb) return;
  if (!await confirmDlg('প্রশ্ন মুছুন?', 'এই প্রশ্ন স্থায়ীভাবে মুছে যাবে।', 'মুছুন')) return;
  const done = LOADER.start('মুছে ফেলা হচ্ছে…');
  try {
    const { error } = await sb.from('questions').delete().eq('id', id.value);
    if (error) throw error;
    done(); closeEditor(); toast('মুছে ফেলা হয়েছে');
    DB.refreshBank().catch(() => {});
  } catch (e: any) { done(); toast(e?.message || 'ব্যর্থ', 'err'); }
}

const imageEnabled = computed(() => IMAGE_HOST.enabled());
</script>

<template>
  <div v-if="open" class="overlay" @click.self="closeEditor">
    <div class="dialog wide" role="dialog" aria-modal="true">
      <div class="spread">
        <h3 style="margin:0"><i class="fa-solid fa-file-pen"></i> {{ id ? 'প্রশ্ন সম্পাদনা' : 'নতুন প্রশ্ন' }}</h3>
        <button class="icon-btn" aria-label="বন্ধ" @click="closeEditor"><i class="fa-solid fa-xmark"></i></button>
      </div>

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.5rem">
        <label class="small">বিষয়
          <select v-model="form.subject_id" class="input">
            <option v-for="s in ui.subjects" :key="s.id" :value="s.id">{{ s.name_bn }}</option>
          </select>
        </label>
        <label class="small">অধ্যায়
          <select v-model="form.chapter_id" class="input">
            <option value="">(অধ্যায় নেই)</option>
            <option v-for="c in chapters" :key="c.id" :value="c.id">{{ c.title_bn }}</option>
          </select>
        </label>
        <label class="small">ধরন
          <select v-model="form.base_type" class="input">
            <option v-for="(v, k) in TYPE" :key="k" :value="k">{{ v.label }}</option>
          </select>
        </label>
        <label class="small">স্ট্যাটাস
          <select v-model="form.status" class="input">
            <option value="draft">খসড়া</option><option value="published">প্রকাশিত</option><option value="needs_review">পর্যালোচনা</option>
          </select>
        </label>
      </div>

      <label class="f">প্রশ্ন (বাংলা) *</label>
      <textarea v-model="form.question_bn" class="input" rows="2"></textarea>
      <label class="f">প্রশ্ন (English)</label>
      <textarea v-model="form.question_en" class="input" rows="2"></textarea>

      <label class="f">উত্তর (বাংলা) <span v-if="imageEnabled" class="tiny muted"><i class="fa-solid fa-image"></i> ছবি যোগ করা যাবে</span></label>
      <RichEditor ref="editorRef" :model-value="form.answer_bn" :height="260" />

      <label class="f">উত্তর (English)</label>
      <textarea v-model="form.answer_en" class="input" rows="2"></textarea>

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.5rem">
        <label class="small">বোর্ড সাল (কমা)<input v-model="form.board_years" class="input" /></label>
        <label class="small">গুরুত্ব
          <select v-model="form.importance_tier" class="input">
            <option v-for="(v, k) in TIER" :key="k" :value="k">{{ v.label }}</option>
          </select>
        </label>
        <label class="small">ট্যাগ (কমা)<input v-model="form.topic_tags" class="input" /></label>
      </div>
      <label class="f">বিকল্প (অথবা) — প্রতি লাইনে একটি</label>
      <textarea v-model="form.alternatives" class="input" rows="2"></textarea>

      <div class="row-end mt">
        <button v-if="id" class="btn danger" @click="del"><i class="fa-solid fa-trash"></i> মুছুন</button>
        <button class="btn ghost" @click="closeEditor">বাতিল</button>
        <button class="btn primary" @click="save"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ</button>
      </div>
    </div>
  </div>
</template>
