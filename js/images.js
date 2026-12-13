/* ==========================================================================
   Image upload — imgbb (https://api.imgbb.com).

   The rich-text editor asks for a URL after the teacher picks a file; we POST
   the file to imgbb with the site's key and hand back the hosted URL.

   Notes:
   - The key is a *public client key* (like the Supabase anon key in config.js);
     it is not a secret, but it can be rotated at https://imgbb.com.
   - imgbb accepts a file up to 32 MB, but a question answer with a photo ought
     to stay small, so we cap at 5 MB and downscale big photos in the browser
     with a canvas before uploading. That keeps the bank fast and stays clear of
     imgbb's per-request limits.
   - Failures are surfaced with the reason imgbb gave, never swallowed.
   ========================================================================== */
const IMAGE_HOST = (() => {
  const cfg = window.APP_CONFIG || {};
  const key = String(cfg.imgbbKey || '').trim();
  const maxMB = Number(cfg.imageMaxMB || 5);
  const maxSide = Number(cfg.imageMaxSide || 1600);
  const endpoint = cfg.imgbbUrl || 'https://api.imgbb.com/1/upload';

  const enabled = () => !!key;

  /* Downscale + re-encode large photos so uploads are quick on mobile data.
     Returns the original File when it is already small or is a GIF/SVG. */
  async function prepare(file) {
    if (!file) throw new Error('কোনো ফাইল বাছাই করা হয়নি');
    if (!/^image\//.test(file.type || '')) throw new Error('শুধু ছবি আপলোড করা যায়');
    if (file.size > maxMB * 1024 * 1024) throw new Error(`ছবিটি ${maxMB} MB-এর বেশি`);
    /* animated images and vectors do not survive a canvas round-trip */
    if (/gif|svg/i.test(file.type)) return file;
    try {
      const bmp = await withTimeout(loadBitmap(file), 5000);
      const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      if (scale >= 1 && file.size < 900 * 1024) { if (bmp.close) bmp.close(); return file; }
      const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      const type = /png/i.test(file.type) ? 'image/png' : 'image/jpeg';
      const blob = await new Promise(res => canvas.toBlob(res, type, 0.86));
      if (!blob) return file;
      const ext = type === 'image/png' ? 'png' : 'jpg';
      return new File([blob], (file.name || 'image').replace(/\.[^.]+$/, '') + '.' + ext, { type });
    } catch {
      return file;                       // any decode problem: upload the original
    }
  }

  /* A decode that never finishes must not hang the upload: fall back to the
     original file after a few seconds (it is still a valid image). */
  function withTimeout(p, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('ছবি প্রস্তুত করা যায়নি')), ms);
      p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
    });
  }

  function loadBitmap(file) {
    if (window.createImageBitmap) return createImageBitmap(file);
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ছবি পড়া যায়নি')); };
      img.src = url;
    });
  }

  /* POST the image, return { url, thumb, delete_url, id } */
  async function upload(file) {
    if (!enabled()) throw new Error('imgbb কী সেট করা নেই — js/config.js-এ imgbbKey দিন');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('ইন্টারনেট নেই');
    const ready = await prepare(file);
    const form = new FormData();
    form.append('image', ready, ready.name || 'image');
    form.append('name', (ready.name || 'question-image').replace(/\.[^.]+$/, '').slice(0, 60));

    let res;
    try {
      res = await fetch(`${endpoint}?key=${encodeURIComponent(key)}`, { method: 'POST', body: form });
    } catch (e) {
      throw new Error('imgbb-তে পৌঁছানো যায়নি — ইন্টারনেট বা ব্লকিং পরীক্ষা করুন');
    }
    let json = null;
    try { json = await res.json(); } catch { /* handled below */ }
    const parsed = parseImgbbResponse(json);
    if (!res.ok || !parsed.ok) {
      throw new Error(parsed.error || `আপলোড ব্যর্থ (HTTP ${res.status})`);
    }
    return parsed.data;
  }

  return { enabled, upload, prepare, key: () => key, maxMB: () => maxMB };
})();

/* imgbb answers {success:true,data:{url,display_url,thumb:{url},...}} or
   {success:false,error:{message}} — turn either into one shape. Kept separate
   from upload() so it can be tested without the network. */
function parseImgbbResponse(json) {
  if (!json || typeof json !== 'object') return { ok: false, error: 'imgbb থেকে সঠিক উত্তর আসেনি' };
  const data = json.data || {};
  const url = [data.display_url, data.url, data.image && data.image.url]
    .find(v => typeof v === 'string' && /^https?:\/\//i.test(v.trim()));
  if (json.success === false || json.error) {
    const msg = (json.error && (json.error.message || json.error)) || 'imgbb আপলোড প্রত্যাখ্যান করেছে';
    return { ok: false, error: typeof msg === 'string' ? msg : 'imgbb আপলোড প্রত্যাখ্যান করেছে' };
  }
  if (!url) return { ok: false, error: 'imgbb ছবির ঠিকানা দেয়নি' };
  return {
    ok: true,
    data: {
      url: url.trim(),
      thumb: (data.thumb && data.thumb.url) || url.trim(),
      delete_url: data.delete_url || '',
      id: data.id || '',
      title: data.title || '',
      size: data.size || 0,
    },
  };
}
/* bind the parser to the module (and expose it for tests) */
IMAGE_HOST.parseResponse = parseImgbbResponse;

/* Small helper for callers that only want the URL. */
async function uploadAnswerImage(file) {
  const out = await IMAGE_HOST.upload(file);
  return out.url;
}
