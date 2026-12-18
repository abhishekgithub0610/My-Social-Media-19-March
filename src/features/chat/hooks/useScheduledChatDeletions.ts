import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useAuthStore } from "@/features/account/store/authStore";
import { listChatDeletions } from "../services/chatApi";
import { useChatDrafts } from "./useChatDrafts";

export const chatDeletionsKey = (userId: string | undefined) => ["messaging", userId, "deletions"];

export function useScheduledChatDeletions() {
  const userId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: chatDeletionsKey(userId),
    queryFn: ({ signal }) => listChatDeletions(signal),
    enabled: !!userId,
    refetchInterval: (query) => query.state.data?.some((entry) => entry.status === 0) ? 1_000 : 5_000,
  });
}

interface DraftReceipt {
  userId: string;
  draftKey: string;
  revision: string;
  expiresAt: number;
}

export const useChatDeletionDrafts = create<{
  receipts: Record<string, DraftReceipt>;
  remember: (id: string, receipt: DraftReceipt) => void;
  forget: (id: string) => void;
}>()(persist((set) => ({
  receipts: {},
  remember: (id, receipt) => set(({ receipts }) => ({
    receipts: { ...receipts, [id]: receipt },
  })),
  forget: (id) => set(({ receipts }) => {
    const next = { ...receipts };
    delete next[id];
    return { receipts: next };
  }),
}), { name: "chat-deletion-draft-receipts", storage: createJSONStorage(() => sessionStorage) }));

export function chatDraftRevision(key: string) {
  const drafts = useChatDrafts.getState();
  const draft = drafts.drafts[key];
  if (!draft?.text || draft.sending) return undefined;
  if (!draft.revision) drafts.setDraft(key, draft);
  return useChatDrafts.getState().drafts[key]?.revision;
}
