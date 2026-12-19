/**
 * The home page's "Try it on your own draft" box hands its text to the web app editor across sign-in.
 * It lives only in this tab's sessionStorage (never sent anywhere until the user presses Rewrite in the editor),
 * survives the Google/Microsoft redirect in the same tab, and is removed as soon as the editor reads it.
 */
const KEY = "iv_try_draft";

export const countWords = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export function saveTryDraft(text: string) {
  try { if (text.trim()) sessionStorage.setItem(KEY, text); else sessionStorage.removeItem(KEY); } catch { /* storage blocked: the editor just starts empty */ }
}

export function peekTryDraft(): string | null {
  try { return sessionStorage.getItem(KEY); } catch { return null; }
}

export function takeTryDraft(): string | null {
  try { const t = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return t; } catch { return null; }
}
