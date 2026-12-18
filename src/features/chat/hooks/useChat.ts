import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { isAxiosError } from "axios";
import { useState } from "react";
import { blockChatPerson, canMessagePerson, deleteChatMessage, deleteChatMessages, findChatPeople, getChat, listChats, markChatRead, reportChatMessage, scheduleMessageDeletion, sendChatMessage, getUnreadChatCount, setChatMute } from "../services/chatApi";
import { refreshChatQueries, useChatConnectionStatus } from "../signalr/ChatConnectionProvider";
import type { ChatConversation, ChatDeletion, ChatFilter } from "../types/chat";
import { chatDeletionsKey, useScheduledChatDeletions } from "./useScheduledChatDeletions";

export function useChat(personId: string | null, search: string, composing: boolean) {
  const [selectedFilter, setFilter] = useState<ChatFilter>("all");
  const userId = useAuthStore((state) => state.user?.id);
  const { data: deletions } = useScheduledChatDeletions();
  const deletionCutoffs = new Map<string, number>();
  for (const entry of deletions ?? []) {
    if (!entry.isMessage && (entry.status === 0 || entry.status === 1)) {
      deletionCutoffs.set(entry.personId, Math.max(deletionCutoffs.get(entry.personId) ?? 0, entry.through));
    }
  }
  const queryClient = useQueryClient();
  const status = useChatConnectionStatus();
  const listKey = ["messaging", userId, "conversations"];
  const chatKey = ["messaging", userId, "conversation", personId];

  const refreshInterval = status === "connected" ? 30000 : 5000;
  const { data: hasWaiting } = useQuery({
    queryKey: [...listKey, "has-waiting"],
    queryFn: async ({ signal }) => {
      const page = await listChats(1, "", "waiting", signal);
      return page.items.some((chat) => (chat.waitingCount ?? 0) > 0);
    },
    enabled: !!userId && !composing,
    refetchInterval: refreshInterval,
  });
  if (selectedFilter === "waiting" && hasWaiting === false) setFilter("all");
  const filter = composing || (selectedFilter === "waiting" && hasWaiting !== true) ? "all" : selectedFilter;
  const chats = useInfiniteQuery({
    queryKey: [...listKey, composing ? "" : search, filter],
    queryFn: ({ pageParam, signal }) => listChats(pageParam, composing ? "" : search, filter, signal),
    initialPageParam: 1,
    getNextPageParam: (page) => page.nextPage ?? undefined,
    enabled: !!userId,
    refetchInterval: refreshInterval,
  });
  const chatList = Array.from(new Map(
    chats.data?.pages.flatMap((page) => page.items.map((chat) => [chat.person.id, chat] as const)),
  ).values()).filter((chat) => {
    const through = deletionCutoffs.get(chat.person.id);
    return (through === undefined || chat.latest.position > through) &&
      (filter === "all" || (filter === "unread" ? chat.unreadCount > 0 : (chat.waitingCount ?? 0) > 0));
  });
  const conversation = useQuery({
    queryKey: chatKey,
    queryFn: ({ signal }) => getChat(personId!, signal),
    enabled: !!userId && !!personId,
    refetchInterval: refreshInterval,
    retry: (failureCount, error) => {
      const status = (error as { response?: { status?: number } }).response?.status;
      return status !== 404 && failureCount < 2;
    },
  });
  const people = useQuery({
    queryKey: ["messaging", userId, "people", search],
    queryFn: ({ signal }) => findChatPeople(search, signal),
    enabled: !!userId && composing && search.length > 0,
    retry: false,
  });
  const send = useMutation({
    mutationFn: ({ recipientId, text, requestId }: { recipientId: string; text: string; requestId: string }) =>
      sendChatMessage(recipientId, text, requestId),
    onSuccess: (message, { recipientId }) => {
      queryClient.setQueryData<ChatConversation>(["messaging", userId, "conversation", recipientId], (chat) => {
        if (!chat || chat.messages.some((entry) => entry.position === message.position)) return chat;
        return { ...chat, messages: [...chat.messages, message].sort((a, b) => a.position - b.position) };
      });
    },
    onSettled: (_message, _error, { recipientId }) => {
      void refreshChatQueries(queryClient, listKey);
      void refreshChatQueries(queryClient, ["messaging", userId, "conversation", recipientId]);
    },
  });
  const markRead = useMutation({
    mutationFn: ({ recipientId, positions }: { recipientId: string; positions: number[] }) =>
      markChatRead(recipientId, positions),
    retry: (failureCount, error) =>
      failureCount < 2 && isAxiosError(error) && (!error.response || error.response.status >= 500),
    onSuccess: (_result, { recipientId }) => {
      void refreshChatQueries(queryClient, ["messaging", userId, "unread-count"]);
      void refreshChatQueries(queryClient, listKey);
      void refreshChatQueries(queryClient, ["messaging", userId, "conversation", recipientId]);
    },
  });

  const mute = useMutation({
    mutationFn: ({ recipientId, muted }: { recipientId: string; muted: boolean }) => setChatMute(recipientId, muted),
    onSuccess: (_response, { recipientId, muted }) => {
      const key = ["messaging", userId, "conversation", recipientId];
      queryClient.setQueryData<ChatConversation>(key, (chat) => chat && { ...chat, isMuted: muted });
      void refreshChatQueries(queryClient, key);
      void refreshChatQueries(queryClient, listKey);
      void refreshChatQueries(queryClient, ["messaging", userId, "unread-count"]);
    },
  });

  const messageAction = useMutation({
    mutationFn: async (action: ChatMessageAction) => {
      if (action.kind === "delete") {
        if (!action.forEveryone) return scheduleMessageDeletion(action.personId, action.position);
        await deleteChatMessage(action.personId, action.position, action.forEveryone);
      }
      else if (action.kind === "make-room") await deleteChatMessages(action.personId, action.positions);
      else if (action.kind === "block") await blockChatPerson(action.personId);
      else await reportChatMessage(action.personId, action.position, action.reason, action.description);
    },
    onSuccess: (deletion, action) => {
      if (action.kind === "report") return;
      if (deletion) {
        queryClient.setQueryData<ChatDeletion[]>(chatDeletionsKey(userId), (entries) =>
          [deletion, ...(entries ?? []).filter((entry) => entry.id !== deletion.id)]);
      }
      if (action.kind === "delete") {
        queryClient.setQueryData<ChatConversation>(["messaging", userId, "conversation", action.personId], (chat) => {
          if (!chat || (action.forEveryone && chat.waitingCount)) return chat;
          const messages = action.forEveryone
            ? chat.messages.map((message) => message.position === action.position
              ? { ...message, text: "", isDeleted: true, isRead: true, isWaiting: false }
              : message)
            : chat.messages.filter((message) => message.position !== action.position);
          return { ...chat, messages };
        });
      }
      void refreshChatQueries(queryClient, ["messaging", userId]);
    },
  });

  return { chats, chatList, conversation, people, send, markRead: markRead.mutate, mute, messageAction, status,
    filter, setFilter, hasWaiting: hasWaiting === true };
}

export type ChatMessageAction =
  | { kind: "delete"; personId: string; position: number; forEveryone: boolean }
  | { kind: "make-room"; personId: string; positions: number[] }
  | { kind: "block"; personId: string }
  | { kind: "report"; personId: string; position: number; reason: number; description: string };

export function useCanMessagePerson(personId: string) {
  const userId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: ["messaging", userId, "availability", personId],
    queryFn: ({ signal }) => canMessagePerson(personId, signal),
    enabled: !!userId && !!personId && userId !== personId,
    retry: false,
  }).data === true;
}

export function useUnreadChatCount() {
  const userId = useAuthStore((state) => state.user?.id);
  const status = useChatConnectionStatus();
  return useQuery({
    queryKey: ["messaging", userId, "unread-count"],
    // Keep the shared badge request alive while the navbar remounts between routes.
    queryFn: () => getUnreadChatCount(),
    staleTime: 5_000,
    enabled: !!userId,
    refetchInterval: status === "connected" ? 30000 : 5000,
  }).data ?? 0;
}
