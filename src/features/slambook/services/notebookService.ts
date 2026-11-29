import { isAxiosError, type AxiosRequestConfig } from "axios";
import { baseClient } from "@/shared/api/baseClient";
import { getBuddies } from "@/features/buddies/services/buddyApi";
import type { Book, FollowUp, Invitation, NotebookAction, Person, Privacy, RecipientOption } from "../types";

type Envelope<T> = { result: T; error?: { message?: string }; errors?: { message?: string }[] };
type Page<T> = { items: T[]; hasMore: boolean };

async function request<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const { data } = await baseClient.request<Envelope<T>>({
      ...config,
      url: "/slambook" + config.url,
    });
    if (data?.result === undefined) throw new Error("The API returned an unexpected Slambook response.");
    return data.result;
  } catch (error) {
    if (!isAxiosError<Envelope<unknown>>(error)) throw error;
    const message = error.response?.data?.error?.message ?? error.response?.data?.errors?.[0]?.message;
    if (error.response?.status === 409) {
      throw new Error((message || "This action conflicts with the current state.") + " Reopen the item to load the latest version.");
    }
    if (error.response?.status === 429) throw new Error("Too many requests. Wait a moment and try again.");
    if (error.response?.status === 401) throw new Error("Sign in again to use Slambook.");
    throw new Error(message || "Could not reach Slambook or complete the request. Check the API and try again.");
  }
}

async function list<T>(url: string, signal: AbortSignal): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const result = await request<Page<T>>({ url, params: { page, size: 50 }, signal });
    items.push(...result.items);
    if (!result.hasMore) return items;
  }
}

export const notebookService = {
  books: (signal: AbortSignal) => list<Book>("/books", signal),
  invitations: (signal: AbortSignal) => list<Invitation>("/invitations", signal),
  followUp: (id: string, signal: AbortSignal) => request<FollowUp>({ url: "/invitations/" + id + "/follow-up", signal }),
  async contacts(signal: AbortSignal): Promise<RecipientOption[]> {
    const [following, recipients] = await Promise.all([
      getBuddies("following", signal),
      list<Person>("/eligible-recipients", signal),
    ]);
    const options = new Map<string, RecipientOption>();
    for (const buddy of following) {
      options.set(buddy.id.toLowerCase(), {
        id: buddy.id, name: buddy.displayName, username: buddy.buddyName, eligible: false,
      });
    }
    for (const recipient of recipients) {
      const key = recipient.id.toLowerCase();
      const followed = options.get(key);
      options.set(key, { ...recipient, name: recipient.name || followed?.name || "User",
        username: followed?.username, eligible: true });
    }
    return [...options.values()].sort((a, b) => a.name.localeCompare(b.name));
  },
  invitation: (id: string, signal: AbortSignal) => request<Invitation>({ url: "/invitations/" + id, signal }),
  privacy: (signal: AbortSignal) => request<Privacy>({ url: "/privacy", signal }),

  change(action: NotebookAction): Promise<Book | Invitation | FollowUp | string[] | boolean> {
    switch (action.type) {
      case "save": {
        const { id, version, title, description, status, questions, cover } = action.book;
        return request<Book>({ method: version ? "PUT" : "POST", url: version ? "/books/" + id : "/books",
          data: { title, description, status, questions, version, cover } });
      }
      case "send": {
        const { bookId, recipientIds, message, key } = action;
        return request<string[]>({ method: "POST", url: "/invitations", data: { bookId, recipientIds, message },
          headers: { "Idempotency-Key": key } });
      }
      case "draft":
      case "submit":
      case "revise":
        return request<Invitation>({ method: action.type === "submit" ? "POST" : "PUT",
          url: "/invitations/" + action.invitationId + "/" + (action.type === "revise" ? "response" : action.type),
          data: { version: action.version, answers: action.answers, draftQuestion: action.draftQuestion } });
      case "cancel":
      case "decline":
        return request<Invitation>({ method: "POST", url: "/invitations/" + action.invitationId + "/" + action.type,
          data: { version: action.version } });
      case "remind":
        return request<boolean>({ method: "POST", url: "/invitations/" + action.invitationId + "/remind" });
      case "followUp":
        return request<FollowUp>({ method: "POST", url: "/invitations/" + action.invitationId + "/follow-up",
          data: { bookVersion: action.bookVersion, questionIds: action.questionIds } });
      case "preference":
        return request<boolean>({ method: "PUT", url: "/privacy", data: { acceptInvitations: action.acceptInvitations } });
      case "block":
      case "unblock":
        return request<boolean>({ method: action.type === "block" ? "PUT" : "DELETE",
          url: "/privacy/blocks/" + encodeURIComponent(action.userId) });
    }
  },
};
