/* ==========================================================================
   Loading UX — a top progress bar for indeterminate work and skeleton
   placeholders so no view ever flashes an empty box.
   ========================================================================== */
const LOADER = (() => {
  let bar = null, labelEl = null, pending = 0, trickle = null, value = 0;

  function ensure() {
    if (bar) return;
    bar = document.createElement('div');
    bar.id = 'topbar';
    bar.innerHTML = '<i></i>';
    document.body.appendChild(bar);
    labelEl = document.createElement('div');
    labelEl.id = 'topbar-label';
    document.body.appendChild(labelEl);
  }

  function paint(v) {
    value = Math.max(0, Math.min(100, v));
    if (bar) { bar.style.opacity = value > 0 && value < 100 ? '1' : '0'; bar.firstChild.style.width = value + '%'; }
  }

  /* start(label) — returns a done() fn; nested calls are counted. */
  function start(label) {
    ensure();
    pending++;
    if (pending === 1) {
      value = 8; paint(value);
      if (labelEl) { labelEl.textContent = label || ''; labelEl.classList.toggle('show', !!label); }
      clearInterval(trickle);
      trickle = setInterval(() => { if (value < 88) paint(value + (88 - value) * 0.12); }, 180);
    }
    let done = false;
    return function done_() {
      if (done) return;
      done = true;
      pending = Math.max(0, pending - 1);
      if (pending === 0) {
        clearInterval(trickle);
        paint(100);
        setTimeout(() => { paint(0); if (labelEl) labelEl.classList.remove('show'); }, 240);
      }
    };
  }

  /* Wrap any promise/async fn: const data = await LOADER.track(load(), 'লোড হচ্ছে…') */
  async function track(promise, label) {
    const done = start(label);
    try { return await promise; } finally { done(); }
  }

  return { start, track, get busy() { return pending > 0; } };
})();

/* ---------------------------------------------------------------- skeletons */
const SKELETON = {
  line: (w = '100%') => `<div class="skl skl-line" style="width:${w}"></div>`,

  card() {
    return `<div class="card skl-card" aria-hidden="true">
      <div class="skl skl-line" style="width:62%"></div>
      <div class="skl skl-line" style="width:88%"></div>
      <div class="skl skl-line" style="width:44%"></div>
      <div class="row" style="margin-top:.8rem;gap:.4rem">
        <div class="skl skl-chip"></div><div class="skl skl-chip"></div><div class="skl skl-chip"></div>
      </div>
    </div>`;
  },

  statGrid(n = 5) {
    return `<div class="grid stat-grid">${Array.from({ length: n }, () => `
      <div class="card stat skl-card" aria-hidden="true">
        <div class="skl skl-icon"></div>
        <div class="skl skl-num"></div>
        <div class="skl skl-line" style="width:70%"></div>
      </div>`).join('')}</div>`;
  },

  subjectGrid(n = 3) {
    return `<div class="grid subj-grid">${Array.from({ length: n }, () => `
      <div class="card skl-card" aria-hidden="true">
        <div class="row spread"><div class="skl skl-icon"></div><div class="skl skl-chip"></div></div>
        <div class="skl skl-line" style="width:78%;height:1.1rem;margin-top:.6rem"></div>
        <div class="skl skl-line" style="width:52%"></div>
        <div class="skl skl-bar"></div>
      </div>`).join('')}</div>`;
  },

  /* whole page placeholders, keyed by route */
  view(route) {
    const head = `<div class="view-head"><div>
        <div class="skl skl-line" style="width:190px;height:1.5rem"></div>
        <div class="skl skl-line" style="width:260px;margin-top:.5rem"></div>
      </div><div class="skl skl-chip" style="width:120px;height:2.2rem"></div></div>`;
    switch (route) {
      case 'home':
        return head + this.statGrid(5) + `<div class="skl skl-line" style="width:180px;height:1.2rem;margin:1.4rem 0 .8rem"></div>`
          + this.subjectGrid(3) + `<div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
            <div class="card skl-card"><div class="skl skl-line" style="width:40%"></div>${Array.from({length:5},()=>`<div class="skl skl-line" style="width:100%;margin-top:.7rem"></div>`).join('')}</div>
            <div class="card skl-card"><div class="skl skl-line" style="width:40%"></div><div class="skl skl-block"></div></div>
          </div>` + `<div class="skl skl-line" style="width:280px;height:1.2rem;margin:1.4rem 0 .8rem"></div>`
          + `<div class="grid">${[1,2,3].map(() => this.card()).join('')}</div>`;
      case 'bank':
        return head + `<div class="card mb"><div class="filters">${Array.from({length:5},()=>`<div class="skl skl-input"></div>`).join('')}</div>
          <div class="filters">${Array.from({length:3},()=>`<div class="skl skl-chip" style="width:110px"></div>`).join('')}</div>
          <div class="chapter-row">${Array.from({length:5},()=>`<div class="skl skl-chip" style="width:140px"></div>`).join('')}</div></div>`
          + `<div class="grid">${[1,2,3,4].map(() => this.card()).join('')}</div>`;
      case 'practice':
        return head + `<div class="card skl-card" style="min-height:320px;display:grid;place-items:center">
            <div style="width:70%"><div class="skl skl-line" style="width:100%;height:1.4rem"></div>
            <div class="skl skl-line" style="width:80%;height:1.4rem;margin:.8rem auto"></div>
            <div class="skl skl-block" style="height:52px"></div></div></div>` + this.statGrid(4);
      case 'builder':
        return head + `<div class="builder-grid">
            <div class="card skl-card">${Array.from({length:6},()=>`<div class="skl skl-line" style="width:100%;margin-top:.8rem"></div>`).join('')}</div>
            <div class="card skl-card">${Array.from({length:5},()=>`<div class="skl skl-block" style="height:56px"></div>`).join('')}</div>
          </div>`;
      case 'insights':
        return head + `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
          ${Array.from({length:4},()=>`<div class="card skl-card"><div class="skl skl-line" style="width:46%"></div>
            ${Array.from({length:6},()=>`<div class="skl skl-line" style="width:100%;margin-top:.8rem"></div>`).join('')}</div>`).join('')}</div>`;
      case 'dashboard':
        return head + this.statGrid(4) + `<div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
          ${[1,2,3,4].map(()=>`<div class="card skl-card"><div class="skl skl-line" style="width:50%"></div>
            ${Array.from({length:4},()=>`<div class="skl skl-line" style="width:100%;margin-top:.7rem"></div>`).join('')}</div>`).join('')}</div>`;
      default:
        return head + `<div class="grid">${[1,2,3].map(() => this.card()).join('')}</div>`;
    }
  },
};

/* Show skeletons in the view container (used before the first paint). */
function showSkeleton(route, msg) {
  const el = document.querySelector('#view');
  if (!el) return;
  el.innerHTML = `<div class="skl-wrap" aria-busy="true" aria-live="polite">
      <span class="sr-only">${msg || 'লোড হচ্ছে…'}</span>
      ${SKELETON.view(route || 'home')}
    </div>`;
}
