<script setup lang="ts">
import { printState } from '@/lib/print';
</script>

<template>
  <div id="print-sheet" v-html="printState.html"></div>
</template>
