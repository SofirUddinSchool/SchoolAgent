/* ==========================================================================
   Rich-text editor host — Visual Weaver (MIT, vendored in
   public/vendor/visual-weaver/, loaded lazily the first time a teacher opens
   an answer box).
   ========================================================================== */
import { APP_CONFIG } from '@/config';
import { IMAGE_HOST } from '@/lib/images';
import { toast } from '@/lib/utils';

const SRC = 'vendor/visual-weaver/visual-weaver.umd.js';
const CSS = 'vendor/visual-weaver/visual-weaver.css';

interface VWOptions {
  mode?: string; theme?: string; height?: number | string; placeholder?: string; value?: string;
  wordCount?: boolean; spellcheck?: boolean;
  onImageUpload?: (file: File) => Promise<string>;
  onChange?: (html: string) => void;
  callbacks?: { onImageUpload?: (file: File) => Promise<string>; onChange?: (html: string) => void };
}
interface VWInstance {
  getValue(): string;
  setValue(html: string): void;
  destroy(): void;
  setOptions(o: Partial<VWOptions>): void;
}
type VWClass = new (target: Element | string, opts?: VWOptions) => VWInstance;
declare global {
  interface Window { VisualWeaver?: VWClass }
}

let loading: Promise<VWClass> | null = null;

function assetsReady(): void {
  if (!document.querySelector('link[data-vw-css]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = CSS;
    link.dataset.vwCss = '1';
    document.head.appendChild(link);
  }
}

function loadScript(): Promise<VWClass> {
  if (window.VisualWeaver) return Promise.resolve(window.VisualWeaver);
  if (loading) return loading;
  assetsReady();
  loading = new Promise<VWClass>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('এডিটর লোড হতে সময় নিচ্ছে')), 8000);
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => {
      clearTimeout(timer);
      if (window.VisualWeaver) resolve(window.VisualWeaver);
      else reject(new Error('Visual Weaver লোড হয়নি'));
    };
    s.onerror = () => { clearTimeout(timer); reject(new Error('এডিটর ফাইল লোড করা যায়নি')); };
    document.head.appendChild(s);
  }).catch(e => { loading = null; throw e; });
  return loading;
}

function appTheme(): 'dark' | 'light' {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  return typeof window.matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export interface MountOptions {
  value?: string;
  placeholder?: string;
  height?: number;
  onChange?: (html: string) => void;
}

const instances = new Map<string, { editor: VWInstance; host: HTMLElement }>();

export const RICH_EDITOR = {
  async mount(hostId: string, options: MountOptions = {}): Promise<VWInstance> {
    const host = document.getElementById(hostId);
    if (!host) throw new Error('এডিটর বসানোর জায়গা পাওয়া যায়নি');
    RICH_EDITOR.destroy(hostId);
    const VisualWeaver = await loadScript();
    const editor = new VisualWeaver(host, {
      mode: 'both',
      theme: appTheme(),
      height: options.height || 300,
      placeholder: options.placeholder || 'উত্তর লিখুন…',
      value: options.value || '',
      wordCount: true,
      spellcheck: true,
      onImageUpload: async (file: File) => {
        if (!IMAGE_HOST.enabled()) {
          toast('ছবি আপলোড বন্ধ — imgbb কী সেট করা নেই', 'err');
          throw new Error('imgbb কী সেট করা নেই');
        }
        try {
          const out = await IMAGE_HOST.upload(file);
          toast('ছবি আপলোড হয়েছে', 'ok');
          return out.url;
        } catch (e: any) {
          toast('ছবি আপলোড ব্যর্থ — ' + (e?.message || 'অজানা সমস্যা'), 'err');
          throw e;
        }
      },
      onChange: (html: string) => { if (options.onChange) options.onChange(html); },
    });
    instances.set(hostId, { editor, host });
    return editor;
  },

  get(hostId: string): VWInstance | null {
    const hit = instances.get(hostId);
    return hit ? hit.editor : null;
  },

  /* Current HTML ('' when only an empty paragraph), or null when unmounted. */
  value(hostId: string): string | null {
    const editor = RICH_EDITOR.get(hostId);
    if (!editor) return null;
    const raw = editor.getValue ? editor.getValue() : '';
    if (!String(raw).replace(/<p><br><\/p>|<p>\s*<\/p>|<br\s*\/?>/gi, '').trim()) return '';
    return String(raw).trim();
  },

  destroy(hostId: string): void {
    const hit = instances.get(hostId);
    if (!hit) return;
    try { hit.editor.destroy(); } catch { /* already gone */ }
    instances.delete(hostId);
  },

  destroyAll(): void { [...instances.keys()].forEach(id => RICH_EDITOR.destroy(id)); },

  syncTheme(): void {
    const theme = appTheme();
    instances.forEach(({ editor }) => { try { editor.setOptions({ theme }); } catch { /* older build */ } });
  },

  mounted: (): number => instances.size,
  appTheme,
};

/* Returns a getter for the HTML, or null when the editor could not load (the
   caller then keeps its plain textarea as a fallback). */
export async function mountAnswerEditor(hostId: string, opts: MountOptions = {}): Promise<(() => string | null) | null> {
  try {
    await RICH_EDITOR.mount(hostId, opts);
    return () => RICH_EDITOR.value(hostId);
  } catch (e) {
    console.warn('Rich editor unavailable, falling back to the textarea', e);
    toast('এডিটর লোড হয়নি — সাধারণ লেখার বাক্স ব্যবহার করুন', 'err');
    return null;
  }
}

/* keep theme & lifecycle in step with the app */
export const imageUploadEnabled = () => IMAGE_HOST.enabled() || !!APP_CONFIG.imgbbKey;
