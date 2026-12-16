"use client";

import { useSyncExternalStore } from "react";

import { PRIVACY_ATTRIBUTE, PRIVACY_STORAGE_KEY } from "./mode";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab flipping the setting flips this one too.
  const onStorage = (e: StorageEvent) => {
    if (e.key === PRIVACY_STORAGE_KEY) apply(e.newValue === "on");
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const read = () => document.documentElement.hasAttribute(PRIVACY_ATTRIBUTE);

function apply(on: boolean) {
  document.documentElement.toggleAttribute(PRIVACY_ATTRIBUTE, on);
  for (const l of listeners) l();
}

export function setPrivacy(on: boolean) {
  try {
    if (on) localStorage.setItem(PRIVACY_STORAGE_KEY, "on");
    else localStorage.removeItem(PRIVACY_STORAGE_KEY);
  } catch {
    // Storage blocked: the setting still holds for this page.
  }
  apply(on);
}

/**
 * Whether privacy mode is on. Only for text the CSS can't reach, such as `title` tooltips and
 * strings built for other components; visible values should use <Private>. False on the server.
 */
export function usePrivacy(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
