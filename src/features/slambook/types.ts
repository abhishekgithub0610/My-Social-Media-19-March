import type { Cover } from "./covers";

export const questionTypes = {
  short: "Short text",
  long: "Long text",
  single: "Single choice",
  multiple: "Multiple choice",
  rating: "Rating",
} as const;

export type Question = {
  id: string;
  prompt: string;
  type: keyof typeof questionTypes;
  required: boolean;
  options: string[];
};

export type Book = {
  id: string;
  version?: string;
  title: string;
  description: string;
  cover?: Cover | null;
  questions: Question[];
  status: "draft" | "ready";
};

export type Person = { id: string; name: string; avatar?: string | null };
export type RecipientOption = Person & { username?: string; eligible: boolean };
export type Answers = Record<string, string | string[]>;
export type Invitation = {
  id: string;
  bookId: string;
  followUpToId?: string | null;
  title: string;
  description: string;
  cover?: Cover | null;
  sender: Person;
  recipient: Person;
  message: string;
  sentAt: string;
  status: "pending" | "declined" | "cancelled" | "completed";
  submittedAt: string | null;
  draftSavedAt: string | null;
  draftQuestion?: number | null;
  reminderAvailableAt?: string | null;
  questionCount: number;
  questions: Question[] | null;
  answers: Answers | null;
  version: string;
  responseEditUntil?: string | null;
  responseReadAt?: string | null;
  responseEditedAt?: string | null;
};

export type Privacy = { acceptInvitations: boolean; blocked: Person[] };
export type FollowUp = { bookVersion: string; questions: Question[] };

export type NotebookAction =
  | { type: "save"; book: Book }
  | { type: "send"; bookId: string; recipientIds: string[]; message: string; key: string }
  | { type: "cancel" | "decline"; invitationId: string; version: string }
  | { type: "remind"; invitationId: string }
  | { type: "followUp"; invitationId: string; bookVersion: string; questionIds: string[] }
  | { type: "draft" | "submit" | "revise"; invitationId: string; version: string; answers: Answers; draftQuestion?: number }
  | { type: "preference"; acceptInvitations: boolean }
  | { type: "block" | "unblock"; userId: string };
