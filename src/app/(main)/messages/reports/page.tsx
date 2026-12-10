import type { Metadata } from "next";
import ChatReportQueue from "@/features/chat/components/ChatReportQueue";

export const metadata: Metadata = { title: "Message reports" };

export default function MessageReportsPage() {
  return <ChatReportQueue />;
}
