<script setup lang="ts">
/* Rich-text answer editor host. Mounts Visual Weaver in a detached-safe div,
   keeps the original textarea as a fallback when the bundle cannot load, and
   exposes the getter so parents can read cleaned HTML on save. */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RICH_EDITOR, mountAnswerEditor } from '@/lib/editor';
import { answerHTML } from '@/lib/utils';

const props = withDefaults(defineProps<{
  modelValue?: string;
  placeholder?: string;
  height?: number;
  editorClass?: string;
}>(), { modelValue: '', placeholder: 'উত্তর লিখুন… (ছবি, তালিকা, টেবিল যোগ করা যাবে)', height: 220, editorClass: '' });

const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>();

const hostId = `rt-${Math.random().toString(36).slice(2, 10)}`;
const fallback = ref(false);
const fallbackText = ref(props.modelValue || '');
let getter: (() => string | null) | null = null;

onMounted(async () => {
  const get = await mountAnswerEditor(hostId, {
    value: props.modelValue || '',
    placeholder: props.placeholder,
    height: props.height,
    onChange: html => emit('update:modelValue', html),
  });
  if (!get) { fallback.value = true; emit('update:modelValue', fallbackText.value); return; }
  getter = get;
});

watch(() => props.modelValue, v => {
  if (fallback.value) { fallbackText.value = v; return; }
  const ed = RICH_EDITOR.get(hostId);
  if (ed && v !== RICH_EDITOR.value(hostId)) { try { ed.setValue(v || ''); } catch { /* ignore */ } }
});

onBeforeUnmount(() => { RICH_EDITOR.destroy(hostId); });

/* The cleaned HTML to save (null when nothing is mounted). */
function getAnswerHTML(): string | null {
  if (fallback.value) return fallbackText.value.trim() ? answerHTML(fallbackText.value.trim()) : null;
  const raw = getter ? getter() : null;
  return raw ? answerHTML(raw) : null;
}

function onFallbackInput(e: Event) {
  fallbackText.value = (e.target as HTMLTextAreaElement).value;
  emit('update:modelValue', fallbackText.value);
}

defineExpose({ getAnswerHTML, hostId });
</script>

<template>
  <div class="rt-wrap">
    <div :id="hostId" class="rt-host" :class="editorClass"></div>
    <textarea v-if="fallback" class="input" rows="4" :value="fallbackText" @input="onFallbackInput" :placeholder="placeholder"></textarea>
  </div>
</template>
