<script setup lang="ts">
import { confirmState, answerConfirm } from '@/lib/utils';
</script>

<template>
  <div v-if="confirmState.current" class="overlay" @click.self="answerConfirm(false)">
    <div class="dialog" role="dialog" aria-modal="true">
      <h3>{{ confirmState.current.title }}</h3>
      <p class="muted">{{ confirmState.current.body }}</p>
      <div class="row-end">
        <button class="btn ghost" @click="answerConfirm(false)">বাতিল</button>
        <button class="btn danger" @click="answerConfirm(true)">{{ confirmState.current.okLabel }}</button>
      </div>
    </div>
  </div>
</template>
