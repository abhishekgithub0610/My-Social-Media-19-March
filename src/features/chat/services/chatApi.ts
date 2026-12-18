import { baseClient } from "@/shared/api/baseClient";
import type { ChatDeletion, ChatFilter, ChatConversation, ChatMessage, ChatPerson, ChatPage, ChatPrivacy, ChatReport } from "../types/chat";

const conversationUrl = (personId: string) =>
  `/messaging/conversations/${encodeURIComponent(personId)}`;

export async function listChats(page: number, search: string, filter: ChatFilter, signal?: AbortSignal) {
  return (await baseClient.get<ChatPage>("/messaging/conversations", {
    params: { page, search, unreadOnly: filter === "unread", waitingOnly: filter === "waiting" }, signal,
  })).data;
}

export async function findChatPeople(search: string, signal?: AbortSignal) {
  return (await baseClient.get<ChatPerson[]>("/messaging/people", { params: { search }, signal })).data;
}

export async function getChat(personId: string, signal?: AbortSignal) {
  return (await baseClient.get<ChatConversation>(conversationUrl(personId), { signal })).data;
}

export async function sendChatMessage(personId: string, text: string, requestId: string) {
  return (await baseClient.post<ChatMessage>(conversationUrl(personId), { text, requestId })).data;
}

export async function getUnreadChatCount(signal?: AbortSignal) {
  return (await baseClient.get<{ count: number }>("/messaging/unread-count", { signal })).data.count;
}

export async function markChatRead(personId: string, positions: number[]) {
  await baseClient.patch(`${conversationUrl(personId)}/read`, { positions });
}

export async function canMessagePerson(personId: string, signal?: AbortSignal) {
  return (await baseClient.get<{ available: boolean }>(
    `/messaging/people/${encodeURIComponent(personId)}/availability`, { signal },
  )).data.available;
}

export async function setChatMute(personId: string, muted: boolean) {
  await baseClient.put(`${conversationUrl(personId)}/mute`, { muted });
}

export async function deleteChatMessage(personId: string, position: number, forEveryone: boolean) {
  await baseClient.delete(`${conversationUrl(personId)}/messages/${position}`, { params: { forEveryone } });
}

export async function scheduleMessageDeletion(personId: string, position: number) {
  return (await baseClient.post<ChatDeletion>(`${conversationUrl(personId)}/messages/${position}/deletion`)).data;
}

export async function getChatDeletionPreview(personId: string, signal?: AbortSignal) {
  return (await baseClient.get<{ messageCount: number; waitingCount: number; through: number }>(
    `${conversationUrl(personId)}/deletion-preview`, { signal },
  )).data;
}

export async function listChatDeletions(signal?: AbortSignal) {
  return (await baseClient.get<ChatDeletion[]>("/messaging/deletions", { signal })).data;
}

export async function scheduleChatDeletion(personId: string, through: number) {
  return (await baseClient.post<ChatDeletion>(`${conversationUrl(personId)}/deletion`, { through })).data;
}

export async function undoChatDeletion(id: string) {
  await baseClient.delete(`/messaging/deletions/${encodeURIComponent(id)}`);
}

export async function retryChatDeletion(id: string) {
  await baseClient.post(`/messaging/deletions/${encodeURIComponent(id)}/retry`);
}

export async function confirmChatDeletion(id: string) {
  await baseClient.post(`/messaging/deletions/${encodeURIComponent(id)}/confirm`);
}

export async function deleteChatMessages(personId: string, positions: number[]) {
  await baseClient.post(`${conversationUrl(personId)}/messages/remove`, { positions });
}

export async function reportChatMessage(personId: string, position: number, reason: number, description: string) {
  await baseClient.post(`${conversationUrl(personId)}/messages/${position}/report`, { reason, description });
}

export async function blockChatPerson(personId: string) {
  await baseClient.put(`${conversationUrl(personId)}/block`);
}

export async function listChatReports(page: number, resolved: boolean, signal?: AbortSignal) {
  return (await baseClient.get<ChatReport[]>("/messaging/reports", { params: { page, resolved }, signal })).data;
}

export async function resolveChatReport({ id, note }: { id: string; note: string }) {
  await baseClient.put(`/messaging/reports/${encodeURIComponent(id)}/resolve`, { note });
}

export async function getChatPrivacy(signal?: AbortSignal) {
  return (await baseClient.get<ChatPrivacy>("/messaging/privacy", { signal })).data;
}

export async function setChatPrivacy(followingOnly: boolean) {
  await baseClient.put("/messaging/privacy", { followingOnly });
}

export async function unblockChatPerson(personId: string) {
  await baseClient.delete(`${conversationUrl(personId)}/block`);
}
