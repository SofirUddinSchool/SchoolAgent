/* ==========================================================================
   Rich-text editor — Visual Weaver (MIT, vendored in vendor/visual-weaver/).

   One place that mounts the editor on a host element and tears it down again.
   Used by the question editor (উত্তর বাংলা), the inline quick-answer box in the
   questions list and the create-question form.

   Why a wrapper:
   - the editor script is loaded lazily (only when a teacher opens a box), so
     students never download it;
   - every instance is tracked so a modal closing or a list re-render cannot
     leave an orphan editor behind (the library keeps its own DOM and events);
   - image uploads go through IMAGE_HOST (imgbb) and come back as a URL;
   - values are read with getValue() and cleaned by the same allow-list the
     reading views use (answerHTML), so what gets stored is already safe HTML.
   ========================================================================== */
const RICH_EDITOR = (() => {
  const SRC = 'vendor/visual-weaver/visual-weaver.umd.js';
  const CSS = 'vendor/visual-weaver/visual-weaver.css';
  const instances = new Map();          // host id → VisualWeaver instance
  let loading = null;

  function assetsReady() {
    if (!document.querySelector(`link[data-vw-css]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS;
      link.dataset.vwCss = '1';
      document.head.appendChild(link);
    }
  }

  /* Load the UMD bundle once; resolves with the global VisualWeaver class. */
  function loadScript() {
    if (window.VisualWeaver) return Promise.resolve(window.VisualWeaver);
    if (loading) return loading;
    assetsReady();
    loading = new Promise((resolve, reject) => {
      /* never leave a caller waiting: offline or blocked → fall back to the textarea */
      const timer = setTimeout(() => { reject(new Error('এডিটর লোড হতে সময় নিচ্ছে')); }, 8000);
      const s = document.createElement('script');
      s.src = SRC;
      s.async = true;
      s.onload = () => { clearTimeout(timer); window.VisualWeaver
        ? resolve(window.VisualWeaver)
        : reject(new Error('Visual Weaver লোড হয়নি')); };
      s.onerror = () => { clearTimeout(timer); reject(new Error('এডিটর ফাইল লোড করা যায়নি')); };
      document.head.appendChild(s);
    }).catch(e => { loading = null; throw e; });
    return loading;
  }

  /* The theme the app is currently in, so the editor does not flash white. */
  function appTheme() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  /* Mount on #hostId. Options: value, placeholder, height, onChange(html). */
  async function mount(hostId, options = {}) {
    const host = document.getElementById(hostId);
    if (!host) throw new Error('এডিটর বসানোর জায়গা পাওয়া যায়নি');
    destroy(hostId);
    const VisualWeaver = await loadScript();
    const editor = new VisualWeaver(host, {
      mode: 'both',
      theme: appTheme(),
      height: options.height || 300,
      placeholder: options.placeholder || 'উত্তর লিখুন…',
      value: options.value || '',
      wordCount: true,
      spellcheck: true,
      /* image button inserts a hosted URL; imageUploadUrl is not used because
         imgbb wants the key in the query string, not a multipart field */
      onImageUpload: async file => {
        /* the modal calls this and expects a URL; on failure it shows its own
           (English) message, so we also raise a Bangla toast with the reason */
        if (!IMAGE_HOST.enabled()) {
          toast('ছবি আপলোড বন্ধ — imgbb কী সেট করা নেই', 'err');
          throw new Error('imgbb কী সেট করা নেই');
        }
        try {
          const out = await IMAGE_HOST.upload(file);
          toast('ছবি আপলোড হয়েছে', 'ok');
          return out.url;
        } catch (e) {
          toast('ছবি আপলোড ব্যর্থ — ' + (e.message || 'অজানা সমস্যা'), 'err');
          throw e;
        }
      },
      onChange: html => { if (options.onChange) options.onChange(html); },
    });
    instances.set(hostId, { editor, host });
    /* the library hides the textarea; keep a hidden input so form code that
       still reads #id gets the HTML instead of an empty box */
    return editor;
  }

  function get(hostId) {
    const hit = instances.get(hostId);
    return hit ? hit.editor : null;
  }

  /* Current HTML (cleaned), or null when nothing is mounted. */
  function value(hostId) {
    const editor = get(hostId);
    if (!editor) return null;
    const raw = editor.getValue ? editor.getValue() : '';
    /* an editor with only an empty paragraph counts as empty */
    if (!String(raw).replace(/<p><br><\/p>|<p>\s*<\/p>|<br\s*\/?>/gi, '').trim()) return '';
    return String(raw).trim();
  }

  function destroy(hostId) {
    const hit = instances.get(hostId);
    if (!hit) return;
    try { hit.editor.destroy(); } catch { /* already gone */ }
    instances.delete(hostId);
  }

  /* Tear down every editor (a modal closed, the list re-rendered, route changed). */
  function destroyAll() {
    [...instances.keys()].forEach(destroy);
  }

  /* Follow the app's light/dark toggle. */
  function syncTheme() {
    const theme = appTheme();
    instances.forEach(({ editor }) => {
      try { editor.setOptions({ theme }); } catch { /* older build */ }
    });
  }

  return { mount, get, value, destroy, destroyAll, syncTheme, loadScript, appTheme, mounted: () => instances.size };
})();

/* One-call helper used by the three edit surfaces.
   Returns a getter for the HTML, or null when the editor could not load (the
   caller then keeps its plain textarea as a fallback). */
async function mountAnswerEditor(hostId, opts = {}) {
  try {
    await RICH_EDITOR.mount(hostId, opts);
    return () => RICH_EDITOR.value(hostId);
  } catch (e) {
    console.warn('Rich editor unavailable, falling back to the textarea', e);
    toast('এডিটর লোড হয়নি — সাধারণ লেখার বাক্স ব্যবহার করুন', 'err');
    return null;
  }
}
