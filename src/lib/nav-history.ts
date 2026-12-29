/**
 * Tracks in-app route history in sessionStorage so detail pages can offer a
 * reliable Back button. Next 16 does not expose a history index in
 * `history.state`, and `document.referrer` is empty for client-side Link
 * navigations — so recording our own stack is the only way to return to the
 * exact previous page (and stay inside the app when opened in a new tab).
 */

const KEY = "aevon-route-stack-v1";
const MAX_ENTRIES = 30;

let lastTracked: string | null = null;

function readStack(): string[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

function writeStack(stack: string[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack.slice(-MAX_ENTRIES)));
  } catch {
    // Private browsing / storage disabled — BackButton falls back to "/".
  }
}

/** Call on every pathname change (from the app shell). */
export function trackRoute(pathname: string) {
  if (typeof window === "undefined") return;
  const stack = readStack();
  if (lastTracked && lastTracked !== pathname && stack[stack.length - 1] !== lastTracked) {
    stack.push(lastTracked);
  }
  lastTracked = pathname;
  writeStack(stack);
}

/** Removes and returns the previous in-app route, if any. */
export function popPreviousRoute(): string | null {
  if (typeof window === "undefined") return null;
  const stack = readStack();
  const prev = stack.pop() ?? null;
  writeStack(stack);
  return prev;
}
