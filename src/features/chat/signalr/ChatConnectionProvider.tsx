"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { createChatConnection } from "./chatConnection";

type ConnectionStatus = "connecting" | "connected" | "reconnecting" | "disconnected";
const ChatConnectionContext = createContext<ConnectionStatus>("connecting");

export function useChatConnectionStatus() {
  return useContext(ChatConnectionContext);
}

export async function refreshChatQueries(queryClient: QueryClient, queryKey: QueryKey) {
  const filters = { queryKey };
  const alreadyFetching = queryClient.isFetching({ ...filters, type: "active" }) > 0;
  const options = { cancelRefetch: false };
  await queryClient.invalidateQueries(filters, options);
  // The in-flight response may reflect the database before the latest send or read.
  if (alreadyFetching) await queryClient.invalidateQueries(filters, options);
}

export default function ChatConnectionProvider({ children }: { children: ReactNode }) {
  const userId = useAuthStore((state) => state.user?.id);
  const queryClient = useQueryClient();
  const [connectionState, setConnectionState] = useState<{ userId: string; status: ConnectionStatus }>();
  const status = connectionState?.userId === userId ? connectionState?.status ?? "connecting" : "connecting";

  useEffect(() => {
    if (!userId) return;
    const connection = createChatConnection();
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const updateStatus = (status: ConnectionStatus) => {
      if (!stopped) setConnectionState({ userId, status });
    };
    const refreshNotifications = () => {
      if (stopped) return;
      void refreshChatQueries(queryClient, ["notification-unread-count", userId]);
      void refreshChatQueries(queryClient, ["notifications", userId]);
    };
    connection.on("NotificationsChanged", refreshNotifications);
    connection.onreconnected(refreshNotifications);
    const markConnected = () => {
      updateStatus("connected");
      if (!stopped) void refreshChatQueries(queryClient, ["messaging", userId]);
    };
    const retryConnection = () => {
      if (stopped) return;
      updateStatus("disconnected");
      retry = setTimeout(start, 5000);
    };
    async function start() {
      try {
        await connection.start();
        markConnected();
      } catch {
        retryConnection();
      }
    }
    connection.on("ConversationChanged", (changedPersonId: string) => {
      if (stopped) return;
      void refreshChatQueries(queryClient, ["messaging", userId, "conversations"]);
      void refreshChatQueries(queryClient, ["messaging", userId, "unread-count"]);
      void refreshChatQueries(queryClient, ["messaging", userId, "deletions"]);
      void refreshChatQueries(queryClient, ["messaging", userId, "conversation", changedPersonId]);
    });
    connection.onreconnecting(() => updateStatus("reconnecting"));
    connection.onreconnected(markConnected);
    connection.onclose(retryConnection);
    void start();

    return () => {
      stopped = true;
      clearTimeout(retry);
      void connection.stop();
    };
  }, [queryClient, userId]);

  return <ChatConnectionContext.Provider value={status}>{children}</ChatConnectionContext.Provider>;
}
