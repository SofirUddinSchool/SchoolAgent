<script setup lang="ts">
/* Self-contained skeleton placeholders (the old SKELETON helper, as a component).
   `route` picks a layout; `n` sets card/stat counts. */
withDefaults(defineProps<{ route?: string; n?: number }>(), { route: 'default', n: 3 });
</script>

<template>
  <div class="skl-wrap" aria-busy="true" aria-live="polite">
    <div class="view-head">
      <div>
        <div class="skl skl-line" style="width:190px;height:1.5rem"></div>
        <div class="skl skl-line" style="width:260px;margin-top:.5rem"></div>
      </div>
      <div class="skl skl-chip" style="width:120px;height:2.2rem"></div>
    </div>

    <template v-if="route === 'home'">
      <div class="grid stat-grid">
        <div v-for="i in 5" :key="i" class="card stat skl-card">
          <div class="skl skl-icon"></div><div class="skl skl-num"></div><div class="skl skl-line" style="width:70%"></div>
        </div>
      </div>
      <div class="skl skl-line" style="width:180px;height:1.2rem;margin:1.4rem 0 .8rem"></div>
      <div class="grid subj-grid">
        <div v-for="i in 3" :key="i" class="card skl-card">
          <div class="row spread"><div class="skl skl-icon"></div><div class="skl skl-chip"></div></div>
          <div class="skl skl-line" style="width:78%;height:1.1rem;margin-top:.6rem"></div>
          <div class="skl skl-line" style="width:52%"></div>
          <div class="skl skl-bar"></div>
        </div>
      </div>
      <div class="grid" style="margin-top:1rem">
        <div v-for="i in 3" :key="i" class="card skl-card">
          <div class="skl skl-line" style="width:62%"></div>
          <div class="skl skl-line" style="width:88%"></div>
          <div class="skl skl-line" style="width:44%"></div>
        </div>
      </div>
    </template>

    <template v-else-if="route === 'bank'">
      <div class="card mb">
        <div class="filters"><div v-for="i in 5" :key="i" class="skl skl-input"></div></div>
      </div>
      <div class="grid">
        <div v-for="i in 4" :key="i" class="card skl-card">
          <div class="skl skl-line" style="width:62%"></div>
          <div class="skl skl-line" style="width:88%"></div>
          <div class="skl skl-line" style="width:44%"></div>
        </div>
      </div>
    </template>

    <template v-else-if="route === 'practice'">
      <div class="card skl-card" style="min-height:320px;display:grid;place-items:center">
        <div style="width:70%">
          <div class="skl skl-line" style="width:100%;height:1.4rem"></div>
          <div class="skl skl-line" style="width:80%;height:1.4rem;margin:.8rem auto"></div>
          <div class="skl skl-block" style="height:52px"></div>
        </div>
      </div>
      <div class="grid stat-grid" style="margin-top:1rem">
        <div v-for="i in 4" :key="i" class="card stat skl-card"><div class="skl skl-icon"></div><div class="skl skl-num"></div><div class="skl skl-line" style="width:70%"></div></div>
      </div>
    </template>

    <template v-else-if="route === 'builder'">
      <div class="builder-grid">
        <div class="card skl-card"><div v-for="i in 6" :key="i" class="skl skl-line" style="width:100%;margin-top:.8rem"></div></div>
        <div class="card skl-card"><div v-for="i in 5" :key="i" class="skl skl-block" style="height:56px"></div></div>
      </div>
    </template>

    <template v-else-if="route === 'insights'">
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div v-for="i in 4" :key="i" class="card skl-card">
          <div class="skl skl-line" style="width:46%"></div>
          <div v-for="j in 6" :key="j" class="skl skl-line" style="width:100%;margin-top:.8rem"></div>
        </div>
      </div>
    </template>

    <template v-else-if="route === 'dashboard'">
      <div class="grid stat-grid">
        <div v-for="i in 4" :key="i" class="card stat skl-card"><div class="skl skl-icon"></div><div class="skl skl-num"></div><div class="skl skl-line" style="width:70%"></div></div>
      </div>
      <div class="grid" style="margin-top:1rem;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <div v-for="i in 4" :key="i" class="card skl-card">
          <div class="skl skl-line" style="width:50%"></div>
          <div v-for="j in 4" :key="j" class="skl skl-line" style="width:100%;margin-top:.7rem"></div>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="grid">
        <div v-for="i in n" :key="i" class="card skl-card">
          <div class="skl skl-line" style="width:62%"></div>
          <div class="skl skl-line" style="width:88%"></div>
          <div class="skl skl-line" style="width:44%"></div>
        </div>
      </div>
    </template>
  </div>
</template>
