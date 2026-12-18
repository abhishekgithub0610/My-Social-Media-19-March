"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { useAuthStore } from "@/features/account/store/authStore";
import { emptyDraft, useChatDrafts } from "../hooks/useChatDrafts";
import { useMessageDeletionPreviews } from "../hooks/useMessageDeletionPreviews";
import { chatDeletionsKey, useChatDeletionDrafts, useScheduledChatDeletions } from "../hooks/useScheduledChatDeletions";
import { confirmChatDeletion, retryChatDeletion, undoChatDeletion } from "../services/chatApi";
import { refreshChatQueries } from "../signalr/ChatConnectionProvider";
import type { ChatDeletion } from "../types/chat";

function MessageDeletionPreview({ entry, id }: { entry: ChatDeletion; id: string }) {
  const pathname = usePathname();
  const person = useSearchParams().get("person");
  const userId = useAuthStore((state) => state.user?.id);
  const preview = useMessageDeletionPreviews((previews) => previews[entry.id]);
  if (pathname !== "/messages" || person !== entry.personId || !preview || preview.userId !== userId) return null;

  return <span id={id} className="d-block text-truncate small text-body-secondary">{preview.text}</span>;
}

function UndoChatDeletion({ entry, undo, confirm, pending, confirmError }: {
  entry: ChatDeletion;
  undo: () => void;
  confirm: () => void;
  pending: boolean;
  confirmError: boolean;
}) {
  const previewId = useId();
  const deadline = new Date(entry.deadline).getTime();
  const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  const expired = secondsLeft === 0;

  useEffect(() => {
    let timer: number;
    function updateCountdown() {
      const remaining = Math.max(0, deadline - Date.now());
      const seconds = Math.ceil(remaining / 1000);
      setSecondsLeft(seconds);
      if (seconds > 0) {
        timer = window.setTimeout(updateCountdown, entry.isMessage ? remaining - (seconds - 1) * 1000 : remaining);
      }
    }
    timer = window.setTimeout(updateCountdown, 0);
    return () => window.clearTimeout(timer);
  }, [deadline, entry.isMessage]);

  const message = entry.isMessage
    ? expired ? "Undo expired. Deleting message…" : "Message removed from your chat."
    : expired ? "Deleting chat…" : `Chat with ${entry.name} removed.`;

  return (
    <div className="alert alert-secondary d-flex flex-wrap align-items-center gap-3 shadow mb-2">
      <div style={{ minWidth: 0, maxWidth: "18rem" }}>
        <span role="status">{message}</span>
        {entry.isMessage && !expired && (
          <Suspense fallback={null}>
            <MessageDeletionPreview entry={entry} id={previewId} />
          </Suspense>
        )}
      </div>
      {!expired && (
        <>
          <button type="button" className="btn btn-link p-0" aria-describedby={entry.isMessage ? previewId : undefined}
            disabled={pending} onClick={undo}>Undo</button>
          {!entry.isMessage && (
            <button type="button" className="btn btn-link text-danger p-0" disabled={pending} onClick={confirm}>
              Delete now
            </button>
          )}
          {entry.isMessage && <span aria-hidden="true" className="text-body-secondary small">{secondsLeft}s</span>}
        </>
      )}
      {confirmError && !expired && (
        <span className="w-100" role="alert">Could not start deletion. Try again.</span>
      )}
    </div>
  );
}

export default function PendingChatDeletions() {
  const userId = useAuthStore((state) => state.user?.id);
  const { data } = useScheduledChatDeletions();
  const receipts = useChatDeletionDrafts((state) => state.receipts);
  const forget = useChatDeletionDrafts((state) => state.forget);
  const client = useQueryClient();
  const undo = useMutation({
    mutationFn: ({ id }: { id: string; action: "undo" | "keep" }) => undoChatDeletion(id),
    onSuccess: (_result, { id }) => {
      client.setQueryData<ChatDeletion[]>(chatDeletionsKey(userId), (entries) =>
        entries?.map((entry) => entry.id === id ? { ...entry, status: 2 } : entry));
      void refreshChatQueries(client, ["messaging", userId]);
    },
    onError: () => void refreshChatQueries(client, ["messaging", userId]),
  });
  const retry = useMutation({
    mutationFn: ({ id }: { id: string; deadline: string }) => retryChatDeletion(id),
    onSuccess: (_result, { id, deadline }) => {
      // A status refresh may already have received the worker's result for the retry.
      client.setQueryData<ChatDeletion[]>(chatDeletionsKey(userId), (entries) =>
        entries?.map((entry) => entry.id === id && entry.status === 3 && entry.deadline === deadline
          ? { ...entry, status: 0, deadline: new Date(0).toISOString() }
          : entry));
    },
    onSettled: () => refreshChatQueries(client, ["messaging", userId]),
  });
  const confirm = useMutation({
    mutationFn: ({ id }: { id: string; deadline: string }) => confirmChatDeletion(id),
    onSuccess: (_result, { id, deadline }) => {
      client.setQueryData<ChatDeletion[]>(chatDeletionsKey(userId), (entries) =>
        entries?.map((entry) => entry.id === id && entry.status === 0 && entry.deadline === deadline
          ? { ...entry, deadline: new Date(0).toISOString() }
          : entry));
    },
    onSettled: () => refreshChatQueries(client, ["messaging", userId]),
  });

  useEffect(() => {
    if (!data || !userId) return;
    const byId = new Map(data.map((entry) => [entry.id, entry]));
    for (const [id, receipt] of Object.entries(receipts)) {
      if (receipt.userId !== userId) continue;
      const status = byId.get(id)?.status;
      if (status === 1) {
        const drafts = useChatDrafts.getState();
        if (drafts.drafts[receipt.draftKey]?.revision === receipt.revision) {
          drafts.setDraft(receipt.draftKey, emptyDraft);
        }
        forget(id);
      } else if (status === 2 || receipt.expiresAt <= Date.now()) {
        forget(id);
      }
    }
  }, [data, forget, receipts, userId]);

  const pending = data?.filter((entry) => entry.status === 0) ?? [];
  const latestByTarget = new Map<string, ChatDeletion>();
  for (const entry of data ?? []) {
    const target = JSON.stringify([entry.personId, entry.isMessage ? entry.through : null]);
    if (!latestByTarget.has(target)) latestByTarget.set(target, entry);
  }
  const failed = [...latestByTarget.values()].filter((entry) => entry.status === 3);
  if (!pending.length && !failed.length && !undo.isError) return null;

  return (
    <div className="position-fixed bottom-0 end-0 p-3" style={{ zIndex: 1100 }}>
      {pending.map((entry) => (
        <UndoChatDeletion key={`${entry.id}:${entry.deadline}`} entry={entry} undo={() => undo.mutate({ id: entry.id, action: "undo" })}
          confirm={() => confirm.mutate({ id: entry.id, deadline: entry.deadline })}
          pending={(undo.isPending && undo.variables.id === entry.id) || (confirm.isPending && confirm.variables.id === entry.id)}
          confirmError={confirm.isError && confirm.variables?.id === entry.id} />
      ))}
      {failed.map((entry) => (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-3 shadow mb-2" key={entry.id}>
          <span role="status">{entry.isMessage
            ? `Could not delete a message in your chat with ${entry.name}.`
            : `Could not delete your chat with ${entry.name}.`}</span>
          <button type="button" className="btn btn-link p-0" disabled={retry.isPending || undo.isPending}
            onClick={() => retry.mutate({ id: entry.id, deadline: entry.deadline })}>
            {retry.isPending && retry.variables?.id === entry.id ? "Retrying…" : "Retry deletion"}
          </button>
          <button type="button" className="btn btn-link p-0" disabled={retry.isPending || undo.isPending}
            onClick={() => undo.mutate({ id: entry.id, action: "keep" })}>
            {entry.isMessage ? "Keep message" : "Keep chat"}
          </button>
          {retry.isError && retry.variables?.id === entry.id && (
            <span className="w-100" role="alert">Could not start the retry. Try again.</span>
          )}
          {retry.isSuccess && retry.variables.id === entry.id && retry.variables.deadline !== entry.deadline && (
            <span className="w-100" role="alert">The deletion failed again.</span>
          )}
        </div>
      ))}
      {undo.isError && (
        <div className="alert alert-danger d-flex align-items-center gap-3 shadow mb-2" role="alert">
          {undo.variables?.action === "keep"
            ? "Could not keep this chat. Refresh and try again."
            : "Could not undo this deletion. The Undo window may have expired."}
          <button type="button" className="btn btn-link p-0" onClick={() => undo.reset()}>Dismiss</button>
        </div>
      )}
    </div>
  );
}
