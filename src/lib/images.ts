/* ==========================================================================
   Image upload — imgbb (https://api.imgbb.com).
   Downscale big photos on a canvas, POST to imgbb, hand back the hosted URL.
   Failures carry a Bangla reason and are never swallowed.
   ========================================================================== */
import { APP_CONFIG } from '@/config';

export interface ImgbbUploaded { url: string; thumb: string; delete_url: string; id: string; title: string; size: number }
export interface ImgbbResult { ok: boolean; data?: ImgbbUploaded; error?: string }

export function parseImgbbResponse(json: any): ImgbbResult {
  if (!json || typeof json !== 'object') return { ok: false, error: 'imgbb থেকে সঠিক উত্তর আসেনি' };
  const data = json.data || {};
  const url: string | undefined = [data.display_url, data.url, data.image && data.image.url]
    .find((v: unknown) => typeof v === 'string' && /^https?:\/\//i.test((v as string).trim()));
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

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('ছবি প্রস্তুত করা যায়নি')), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

function loadBitmap(file: File): Promise<{ width: number; height: number; close?: () => void }> {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ছবি পড়া যায়নি')); };
    img.src = url;
  });
}

async function prepare(file: File): Promise<File> {
  const maxMB = APP_CONFIG.imageMaxMB, maxSide = APP_CONFIG.imageMaxSide;
  if (!file) throw new Error('কোনো ফাইল বাছাই করা হয়নি');
  if (!/^image\//.test(file.type || '')) throw new Error('শুধু ছবি আপলোড করা যায়');
  if (file.size > maxMB * 1024 * 1024) throw new Error(`ছবিটি ${maxMB} MB-এর বেশি`);
  if (/gif|svg/i.test(file.type)) return file;
  try {
    const bmp = await withTimeout(loadBitmap(file), 5000);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (scale >= 1 && file.size < 900 * 1024) { if (bmp.close) bmp.close(); return file; }
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bmp as CanvasImageSource, 0, 0, w, h);
    if (bmp.close) bmp.close();
    const type = /png/i.test(file.type) ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, type, 0.86));
    if (!blob) return file;
    const ext = type === 'image/png' ? 'png' : 'jpg';
    return new File([blob], (file.name || 'image').replace(/\.[^.]+$/, '') + '.' + ext, { type });
  } catch {
    return file; // any decode problem: upload the original
  }
}

export const IMAGE_HOST = {
  enabled: (): boolean => !!String(APP_CONFIG.imgbbKey || '').trim(),

  async upload(file: File): Promise<ImgbbUploaded> {
    const key = String(APP_CONFIG.imgbbKey || '').trim();
    if (!key) throw new Error('imgbb কী সেট করা নেই — js/config.js-এ imgbbKey দিন');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('ইন্টারনেট নেই');
    const ready = await prepare(file);
    const form = new FormData();
    form.append('image', ready, ready.name || 'image');
    form.append('name', (ready.name || 'question-image').replace(/\.[^.]+$/, '').slice(0, 60));

    let res: Response;
    try {
      res = await fetch(`${APP_CONFIG.imgbbUrl}?key=${encodeURIComponent(key)}`, { method: 'POST', body: form });
    } catch {
      throw new Error('imgbb-তে পৌঁছানো যায়নি — ইন্টারনেট বা ব্লকিং পরীক্ষা করুন');
    }
    let json: unknown = null;
    try { json = await res.json(); } catch { /* handled below */ }
    const parsed = parseImgbbResponse(json);
    if (!res.ok || !parsed.ok || !parsed.data) {
      throw new Error(parsed.error || `আপলোড ব্যর্থ (HTTP ${res.status})`);
    }
    return parsed.data;
  },

  prepare,
};

export async function uploadAnswerImage(file: File): Promise<string> {
  const out = await IMAGE_HOST.upload(file);
  return out.url;
}
