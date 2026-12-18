import { create } from "zustand";
import type { ChatDeletion } from "../types/chat";

type Preview = { userId: string; text: string };

export const useMessageDeletionPreviews = create<Record<string, Preview>>(() => ({}));

export function rememberMessageDeletionPreview(userId: string, deletion: ChatDeletion, text: string) {
  const characters = Array.from(text.replace(/\s+/g, " ").trim());
  const remaining = Date.parse(deletion.deadline) - Date.now();
  if (!characters.length || remaining <= 0) return;
  const preview = { userId, text: characters.slice(0, 80).join("") + (characters.length > 80 ? "…" : "") };
  useMessageDeletionPreviews.setState({ [deletion.id]: preview });
  window.setTimeout(() => {
    useMessageDeletionPreviews.setState((previews) => {
      if (previews[deletion.id] !== preview) return previews;
      const next = { ...previews };
      delete next[deletion.id];
      return next;
    }, true);
  }, remaining);
}
