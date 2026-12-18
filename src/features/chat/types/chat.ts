export const CHAT_CHARACTER_LIMIT = 10_000;
export const DELETED_MESSAGE_TEXT = "This message was deleted";
export type ChatFilter = "all" | "unread" | "waiting";

export interface ChatDeletion {
  id: string;
  personId: string;
  name: string;
  through: number;
  deadline: string;
  status: 0 | 1 | 2 | 3;
  isMessage?: boolean;
}

export interface ChatPerson {
  id: string;
  name: string;
  avatar: string | null;
}

export interface ChatMessage {
  position: number;
  senderId: string;
  text: string;
  sentAt: string;
  isRead: boolean;
  isWaiting?: boolean;
  isDeleted?: boolean;
}

export interface ChatSummary {
  person: ChatPerson;
  latest: ChatMessage;
  unreadCount: number;
  waitingCount?: number;
  isMuted: boolean;
}

export interface ChatPage {
  items: ChatSummary[];
  nextPage: number | null;
}

export interface ChatConversation {
  person: ChatPerson;
  messages: ChatMessage[];
  isMuted: boolean;
  waitingCount?: number;
  waitingLengths?: number[];
}

export interface ChatReport {
  id: string;
  reporterId: string;
  senderId: string;
  position: number;
  text: string;
  sentAt: string;
  reason: number;
  description: string | null;
  reportedAt: string;
  resolvedAt: string | null;
  resolvedById: string | null;
  resolvedByName: string | null;
  resolutionNote: string | null;
}

export interface ChatPrivacy {
  followingOnly: boolean;
  blocked: ChatPerson[];
}
