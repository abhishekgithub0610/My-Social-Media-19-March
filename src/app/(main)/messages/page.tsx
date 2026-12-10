import type { Metadata } from "next";
import { Suspense } from "react";
import ChatWindow from "@/features/chat/components/ChatWindow";

export const metadata: Metadata = { title: "Messaging" };

export default function MessagesPage() {
  return (
    <Suspense fallback={null}>
      <ChatWindow />
    </Suspense>
  );
}
