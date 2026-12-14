/* Bridges used by the app shell: email-confirm redirect handler. */
import type { defineComponent } from 'vue';

type AuthDialogExpose = { handleRedirect: () => Promise<boolean> };

export async function AUTH_UI_HANDLE(dlg: AuthDialogExpose | null): Promise<boolean> {
  if (!dlg) return false;
  try { return await dlg.handleRedirect(); } catch { return false; }
}

/* Small helpers for opening UI the old code did with window.* — components
   dispatch these events so the shell can react without globals. */
export function emitPickSubject(id: string): void {
  window.dispatchEvent(new CustomEvent('ms:pick-subject', { detail: id }));
}
export function emitQuickPractice(mode: string): void {
  window.dispatchEvent(new CustomEvent('ms:quick-practice', { detail: mode }));
}
export function emitOpenAuth(mode: 'in' | 'up' | 'reset' = 'in'): void {
  window.dispatchEvent(new CustomEvent('ms:open-auth', { detail: mode }));
}
