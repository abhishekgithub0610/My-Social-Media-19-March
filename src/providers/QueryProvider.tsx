"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import ChatConnectionProvider from "@/features/chat/signalr/ChatConnectionProvider";
import PendingChatDeletions from "@/features/chat/components/PendingChatDeletions";

export default function QueryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [client] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={client}>
      <ChatConnectionProvider>{children}</ChatConnectionProvider>
      <PendingChatDeletions />
    </QueryClientProvider>
  );
}
