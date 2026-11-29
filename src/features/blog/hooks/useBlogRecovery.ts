"use client";

import { readDraftCover, writeDraftCover } from "../services/blogDraftCovers";
import { useBlogLocalStorage } from "./useBlogLocalStorage";

type DraftRecovery = {
  savedAt: string;
  baseVersion?: string;
  title: string;
  summary: string;
  body: string;
  tags: string;
  categories: string[];
  isHtml: boolean;
  removeCover: boolean;
  scheduledLocal?: string;
  hadUpload: boolean;
  coverName?: string;
  coverSize?: number;
  coverModified?: number;
};

function parse(raw: string | null): DraftRecovery | null {
  try {
    const state = raw ? JSON.parse(raw) as Partial<DraftRecovery> : null;
    if (state && typeof state.savedAt === "string" && typeof state.title === "string" &&
      typeof state.summary === "string" && typeof state.body === "string" &&
      typeof state.tags === "string" && Array.isArray(state.categories)) return state as DraftRecovery;
  } catch { /* A damaged browser copy can be ignored. */ }
  return null;
}

export function useBlogRecovery(id?: string, serverVersion?: string) {
  const { key, value, write } = useBlogLocalStorage(`recovery:${id ?? "new"}`);
  const stored = parse(value);
  const draft = stored && stored.baseVersion === serverVersion ? stored : null;

  return {
    draft,
    clear() {
      const cleared = write(null);
      if (cleared && key) void writeDraftCover(key).catch(() => undefined);
      return cleared;
    },
    async loadCover() {
      if (!key || !draft?.hadUpload) return undefined;
      const file = await readDraftCover(key).catch(() => undefined);
      return file && file.name === draft.coverName && file.size === draft.coverSize &&
        file.lastModified === draft.coverModified ? file : undefined;
    },
    async saveCover(file?: File) {
      if (!key) return false;
      try { await writeDraftCover(key, file); return true; }
      catch { return false; }
    },
    save(form: HTMLFormElement) {
      const values = new FormData(form);
      const coverValue = values.get("coverPhoto");
      const cover = coverValue instanceof File && coverValue.size > 0 ? coverValue : undefined;
      const snapshot: DraftRecovery = {
        savedAt: new Date().toISOString(),
        baseVersion: serverVersion,
        title: String(values.get("title") ?? ""),
        summary: String(values.get("summary") ?? ""),
        body: String(values.get("body") ?? ""),
        tags: String(values.get("tags") ?? ""),
        categories: values.getAll("categories").map(String),
        isHtml: values.get("format") === "html",
        scheduledLocal: String(values.get("scheduledLocal") ?? ""),
        removeCover: values.has("removeCover") && !cover,
        hadUpload: Boolean(cover),
        coverName: cover?.name,
        coverSize: cover?.size,
        coverModified: cover?.lastModified,
      };
      return write(JSON.stringify(snapshot));
    },
  };
}
