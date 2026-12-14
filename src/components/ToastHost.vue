<script setup lang="ts">
import { toasts } from '@/lib/utils';
</script>

<template>
  <div class="toast-box" aria-live="polite" aria-atomic="true">
    <div v-for="t in toasts.list" :key="t.id" class="toast" :class="[`toast-${t.kind}`, { show: t.show }]">{{ t.msg }}</div>
  </div>
</template>
