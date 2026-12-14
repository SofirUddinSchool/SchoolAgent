<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { num } from '@/lib/state';
import { sb } from '@/lib/supabase';
import { AUTH } from '@/lib/auth';
import { LOADER } from '@/lib/loading';
import { fmtDate, toast } from '@/lib/utils';
import { emitOpenAuth } from '@/lib/auth-ui';
import { useRouter } from 'vue-router';

const router = useRouter();
const go = (name: string): void => { void router.push({ name }); };

const gate = computed(() => (!AUTH.isSignedIn() ? 'signin' : !AUTH.isTeacher() ? 'role' : ''));

const TOOL_DEFS = {
  routine: { label: 'রুটিন', icon: 'calendar-days' },
  attendance: { label: 'উপস্থিতি', icon: 'clipboard-check' },
  marks: { label: 'নম্বর', icon: 'square-poll-vertical' },
  notice: { label: 'নোটিশ', icon: 'envelope' },
} as const;
type ToolKind = keyof typeof TOOL_DEFS;

const kind = ref<ToolKind>('routine');
const rows = ref<any[]>([]);
const loading = ref(false);
const error = ref('');

const DAYS = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার'];
const PERIODS = ['১ম', '২য়', '৩য়', '৪র্থ', '৫ম', '৬ষ্ঠ'];

async function load() {
  if (gate.value || !sb) return;
  loading.value = true; error.value = '';
  const done = LOADER.start('লোড হচ্ছে…');
  try {
    const { data, error: err } = await sb.from('teacher_records').select('*').eq('kind', kind.value).order('created_at', { ascending: false });
    if (err) throw err;
    rows.value = data || [];
  } catch (e: any) { error.value = e?.message || 'লোড ব্যর্থ'; }
  finally { done(); loading.value = false; }
}
function setKind(k: ToolKind) { kind.value = k; void load(); }
onMounted(load);
watch(gate, g => { if (!g) void load(); });

/* routine */
const routine = computed(() => {
  const map: Record<string, any> = {};
  rows.value.forEach(r => { if (r.payload?.day && r.payload?.period) map[r.payload.day + '|' + r.payload.period] = r; });
  return map;
});
const routineForm = ref<{ open: boolean; day: string; period: string; subject: string; className: string; id?: string }>({ open: false, day: '', period: '', subject: '', className: 'নবম' });
function openCell(day: string, period: string) {
  const existing = routine.value[day + '|' + period];
  routineForm.value = { open: true, day, period, subject: existing?.payload?.subject || existing?.title || '', className: existing?.class_name || 'নবম', id: existing?.id };
}
async function saveRoutine() {
  const f = routineForm.value;
  if (!sb || !AUTH.user) return;
  const subject = f.subject.trim(); if (!subject) { toast('বিষয় লিখুন', 'err'); return; }
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try {
    if (f.id) {
      const existing = rows.value.find(r => r.id === f.id);
      const { error: err } = await sb.from('teacher_records').update({ title: subject, class_name: f.className, payload: { ...(existing?.payload || {}), subject } }).eq('id', f.id);
      if (err) throw err;
    } else {
      const { error: err } = await sb.from('teacher_records').insert({ kind: 'routine', title: subject, class_name: f.className, owner_id: AUTH.user.id, payload: { day: f.day, period: f.period, subject } });
      if (err) throw err;
    }
    done(); toast('সংরক্ষিত', 'ok'); routineForm.value.open = false; await load();
  } catch (e: any) { done(); toast(e?.message || 'ব্যর্থ', 'err'); }
}

/* attendance */
const attClass = ref('');
const attNames = ref('');
const attRows = computed(() => rows.value.filter(r => r.title));
async function saveAttendance() {
  const names = attNames.value.split(',').map(s => s.trim()).filter(Boolean);
  if (!names.length) { toast('শিক্ষার্থীর নাম দিন', 'err'); return; }
  await insertRecord({ title: `উপস্থিতি — ${names.length} জন`, class_name: attClass.value.trim(), payload: { present: names, absent: [] } });
  attNames.value = '';
}

/* marks */
const mkClass = ref('');
const mkExam = ref('');
const mkRows = ref('');
const marksRows = computed(() => rows.value);
async function saveMarks() {
  const scores = mkRows.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [name, mark] = l.split(',');
    return { name: (name || '').trim(), mark: +(mark || 0) };
  });
  if (!scores.length) { toast('নম্বর দিন', 'err'); return; }
  await insertRecord({ title: mkExam.value.trim() || 'পরীক্ষা', class_name: mkClass.value.trim(), payload: { scores } });
  mkRows.value = '';
}
const avgScore = (r: any) => { const m = (r.payload?.scores || []).map((s: any) => +s.mark || 0); return m.length ? Math.round(m.reduce((a: number, b: number) => a + b, 0) / m.length) : 0; };
const maxScore = (r: any) => { const m = (r.payload?.scores || []).map((s: any) => +s.mark || 0); return m.length ? Math.max(...m) : 0; };
const countScores = (r: any) => (r.payload?.scores || []).length;

/* notice */
const ntText = ref('');
async function saveNotice() {
  const body = ntText.value.trim(); if (!body) { toast('নোটিশ লিখুন', 'err'); return; }
  await insertRecord({ title: body.split('\n')[0].slice(0, 60), payload: { body } });
  ntText.value = '';
}

async function insertRecord(payload: { title: string; class_name?: string; payload: Record<string, any> }) {
  if (!sb || !AUTH.user) return;
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try {
    const { error: err } = await sb.from('teacher_records').insert({ ...payload, kind: kind.value, owner_id: AUTH.user.id });
    if (err) throw err;
    done(); toast('সংরক্ষিত', 'ok'); await load();
  } catch (e: any) { done(); toast(e?.message || 'ব্যর্থ', 'err'); }
}
</script>

<template>
  <div>
    <div v-if="gate === 'signin'" class="card empty">
      <span class="big"><i class="fa-solid fa-lock"></i></span>
      <b>এই অংশটি শিক্ষকদের জন্য</b>
      <p class="muted">ক্লাস টুলস ব্যবহার করতে সাইন ইন করুন।</p>
      <div class="row" style="justify-content:center"><button class="btn primary" @click="emitOpenAuth('in')">সাইন ইন</button><button class="btn" @click="emitOpenAuth('up')">অ্যাকাউন্ট খুলুন</button></div>
    </div>
    <div v-else-if="gate === 'role'" class="card empty">
      <span class="big"><i class="fa-solid fa-circle-xmark"></i></span>
      <b>শিক্ষক অ্যাক্সেস দরকার</b>
      <p class="muted">আপনার ভূমিকা: <b>{{ AUTH.profile?.role || 'student' }}</b></p>
      <button class="btn" @click="go('account')">অ্যাকাউন্ট দেখুন</button>
    </div>

    <template v-else>
      <div class="view-head">
        <div>
          <h1><i class="fa-solid fa-chalkboard-user"></i> ক্লাস টুলস</h1>
          <p class="muted" style="margin:0">রুটিন, উপস্থিতি, নম্বর ও নোটিশ — সব Supabase-এ</p>
        </div>
        <button class="btn" @click="go('dashboard')"><i class="fa-solid fa-arrow-left"></i> ড্যাশবোর্ড</button>
      </div>

      <div class="chip-row mb">
        <button v-for="(v, k) in TOOL_DEFS" :key="k" class="chip" :class="{ on: kind === k }" @click="setKind(k)">
          <i class="fa-solid" :class="'fa-' + v.icon"></i> {{ v.label }}
        </button>
      </div>

      <div v-if="loading" class="card"><p class="muted">লোড হচ্ছে…</p></div>
      <div v-else-if="error" class="card empty"><b>লোড ব্যর্থ</b><p class="muted">{{ error }}</p><button class="btn" @click="load">আবার চেষ্টা করুন</button></div>

      <template v-else>
        <!-- ROUTINE -->
        <div v-if="kind === 'routine'" class="card">
          <h3><i class="fa-solid fa-calendar-days"></i> সাপ্তাহিক রুটিন</h3>
          <div class="table-wrap">
            <table class="table routine-table">
              <thead><tr><th>দিন</th><th v-for="p in PERIODS" :key="p">{{ p }} ঘণ্টা</th></tr></thead>
              <tbody>
                <tr v-for="d in DAYS" :key="d">
                  <th>{{ d }}</th>
                  <td v-for="p in PERIODS" :key="p">
                    <button class="routine-cell" @click="openCell(d, p)">
                      <template v-if="routine[d + '|' + p]">{{ routine[d + '|' + p].payload?.subject || routine[d + '|' + p].title }}</template>
                      <span v-else class="muted">+</span>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="tiny muted">কোনো ঘরে চাপ দিয়ে বিষয়/শিক্ষক বসান।</p>
        </div>

        <!-- ATTENDANCE -->
        <div v-else-if="kind === 'attendance'" class="card">
          <h3><i class="fa-solid fa-clipboard-check"></i> উপস্থিতি</h3>
          <div class="row mb">
            <input v-model="attClass" class="input" placeholder="শ্রেণি (যেমন নবম)" style="max-width:220px" />
            <input v-model="attNames" class="input" placeholder="শিক্ষার্থীর নাম, কমা দিয়ে" style="flex:1;min-width:160px" />
            <button class="btn primary" @click="saveAttendance"><i class="fa-solid fa-floppy-disk"></i> আজকের উপস্থিতি</button>
          </div>
          <div v-if="attRows.length" class="table-wrap">
            <table class="table">
              <thead><tr><th>শ্রেণি</th><th>তারিখ</th><th>উপস্থিত</th><th>অনুপস্থিত</th></tr></thead>
              <tbody>
                <tr v-for="r in attRows" :key="r.id">
                  <td>{{ r.class_name || '' }}</td><td>{{ fmtDate(r.record_date) }}</td>
                  <td>{{ num((r.payload?.present || []).length) }}</td><td>{{ num((r.payload?.absent || []).length) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="muted small">এখনো উপস্থিতি নেওয়া হয়নি।</p>
        </div>

        <!-- MARKS -->
        <div v-else-if="kind === 'marks'" class="card">
          <h3><i class="fa-solid fa-square-poll-vertical"></i> নম্বর শিট</h3>
          <div class="grid" style="grid-template-columns:1fr 1fr;gap:.5rem">
            <label class="small">শ্রেণি<input v-model="mkClass" class="input" placeholder="নবম" /></label>
            <label class="small">পরীক্ষা<input v-model="mkExam" class="input" placeholder="বার্ষিক" /></label>
          </div>
          <label class="f">নম্বরের তালিকা (প্রতি লাইনে: নাম, নম্বর)</label>
          <textarea v-model="mkRows" class="input" rows="6" placeholder="রহিম, 85&#10;করিম, 72"></textarea>
          <div class="row-end mt"><button class="btn primary" @click="saveMarks"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ</button></div>
          <div v-if="marksRows.length" class="table-wrap mt">
            <table class="table">
              <thead><tr><th>পরীক্ষা</th><th>শ্রেণি</th><th>শিক্ষার্থী</th><th>গড়</th><th>সর্বোচ্চ</th></tr></thead>
              <tbody>
                <tr v-for="r in marksRows" :key="r.id">
                  <td>{{ r.title || '' }}</td><td>{{ r.class_name || '' }}</td><td>{{ num(countScores(r)) }}</td>
                  <td>{{ num(avgScore(r)) }}</td><td>{{ num(maxScore(r)) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="muted small mt">এখনো নম্বর নেই।</p>
        </div>

        <!-- NOTICE -->
        <div v-else class="card">
          <h3><i class="fa-solid fa-envelope"></i> নোটিশ বোর্ড</h3>
          <label class="f">নোটিশ লিখুন</label>
          <textarea v-model="ntText" class="input" rows="3" placeholder="আগামীকাল অভিভাবক সভা…"></textarea>
          <div class="row-end mt"><button class="btn primary" @click="saveNotice"><i class="fa-solid fa-floppy-disk"></i> প্রকাশ করুন</button></div>
          <div class="mt">
            <div v-for="r in rows" :key="r.id" class="notice">
              <div class="spread"><b>{{ r.title || '' }}</b><span class="tiny muted">{{ fmtDate(r.record_date) }}</span></div>
              <p class="small" style="margin:.3rem 0 0">{{ r.payload?.body || '' }}</p>
            </div>
            <p v-if="!rows.length" class="muted small">কোনো নোটিশ নেই।</p>
          </div>
        </div>
      </template>
    </template>

    <div v-if="routineForm.open" class="overlay" @click.self="routineForm.open = false">
      <div class="dialog">
        <h3 style="margin-top:0"><i class="fa-solid fa-calendar-days"></i> {{ routineForm.day }} · {{ routineForm.period }} ঘণ্টা</h3>
        <label class="f">বিষয়</label>
        <input v-model="routineForm.subject" class="input" placeholder="যেমন: পদার্থবিজ্ঞান" />
        <label class="f">শ্রেণি</label>
        <input v-model="routineForm.className" class="input" placeholder="নবম" />
        <div class="row-end mt">
          <button class="btn" @click="routineForm.open = false">বাতিল</button>
          <button class="btn primary" @click="saveRoutine"><i class="fa-solid fa-floppy-disk"></i> সংরক্ষণ</button>
        </div>
      </div>
    </div>
  </div>
</template>
