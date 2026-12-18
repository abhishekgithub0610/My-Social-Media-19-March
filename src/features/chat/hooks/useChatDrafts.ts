import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type Draft = {
  text: string;
  revision?: string;
  requestId?: string;
  sending?: boolean;
  error?: string;
  retryable?: boolean;
  requiresSpace?: boolean;
};

export const emptyDraft: Draft = { text: "" };

export const useChatDrafts = create<{
  drafts: Record<string, Draft>;
  setDraft: (key: string, draft: Draft) => void;
}>()(persist((set) => ({
  drafts: {},
  setDraft: (key, draft) => set(({ drafts }) => {
    if (draft.text) return { drafts: { ...drafts, [key]: { ...draft, revision: crypto.randomUUID() } } };
    const remaining = { ...drafts };
    delete remaining[key];
    return { drafts: remaining };
  }),
}), {
  name: "messaging-drafts",
  storage: createJSONStorage(() => sessionStorage),
  partialize: ({ drafts }) => ({
    drafts: Object.fromEntries(Object.entries(drafts).map(([key, draft]) => [
      key,
      draft.sending
        ? { text: draft.text, revision: draft.revision, requestId: draft.requestId, retryable: true,
            error: "Send status could not be confirmed." }
        : draft,
    ])),
  }),
}));
