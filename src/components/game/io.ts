import { useSyncExternalStore } from "react";

/**
 * Small I/O helpers: JSON in localStorage (which can be missing, full or
 * blocked — private windows, previews), and JSON over fetch.
 */

/** The parsed value stored under `key`, or null if there's none or it can't be read. Validate it before use. */
export function loadJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Store `value` under `key`; silently does nothing if storage is unavailable. */
export function saveJson(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

/** Fetch and parse JSON, failing on an HTTP error. */
export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json() as Promise<T>;
}

const noSubscribe = () => () => {};
/** True in the browser after hydration, false during the server render — gate browser-only state on it. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}
