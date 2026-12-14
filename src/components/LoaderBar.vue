<script setup lang="ts">
import { loaderState } from '@/lib/loading';
</script>

<template>
  <div id="topbar" :style="{ opacity: loaderState.value > 0 && loaderState.value < 100 ? 1 : 0 }"><i :style="{ width: loaderState.value + '%' }"></i></div>
  <div id="topbar-label" :class="{ show: loaderState.showLabel }">{{ loaderState.label }}</div>
</template>
