"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useAuthStore } from "@/features/account/store/authStore";

const changed = "blog-storage-changed";
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, listener);
  };
}

export function useBlogLocalStorage(suffix: string) {
  const account = useAuthStore((state) => state.user?.id);
  const key = account ? `blogs:v1:${account}:${suffix}` : null;
  const read = useCallback(() => {
    try { return key ? window.localStorage.getItem(key) : null; }
    catch { return null; }
  }, [key]);

  const value = useSyncExternalStore(subscribe, read, () => null);

  function write(next: string | null) {
    if (!key) return false;
    try {
      if (next === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, next);
      window.dispatchEvent(new Event(changed));
      return true;
    } catch { return false; }
  }

  return { key, value, read, write };
}
