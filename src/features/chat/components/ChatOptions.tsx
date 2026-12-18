"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Dropdown, Modal } from "react-bootstrap";
import { BsThreeDots } from "react-icons/bs";
import { useAuthStore } from "@/features/account/store/authStore";
import { chatDeletionsKey, chatDraftRevision, useChatDeletionDrafts, useScheduledChatDeletions } from "../hooks/useScheduledChatDeletions";
import { useChatDrafts } from "../hooks/useChatDrafts";
import { getChatDeletionPreview, scheduleChatDeletion } from "../services/chatApi";
import type { ChatDeletion } from "../types/chat";
import styles from "./ChatWindow.module.css";

export default function ChatOptions({ name, personId, onDeleteScheduled, children }: {
  name: string;
  personId: string;
  onDeleteScheduled: () => void;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const userId = useAuthStore((state) => state.user?.id);
  const key = JSON.stringify([userId, personId]);
  const client = useQueryClient();
  const { data: deletions } = useScheduledChatDeletions();
  const pending = deletions?.some((entry) => !entry.isMessage && entry.personId === personId && entry.status === 0);
  const hasDraft = useChatDrafts((state) => !!state.drafts[key]?.text && !state.drafts[key]?.sending);
  const schedule = useMutation({
    mutationFn: ({ through }: { through: number; revision?: string }) => scheduleChatDeletion(personId, through),
    onSuccess: (entry, { revision }) => {
      if (revision && userId) useChatDeletionDrafts.getState().remember(entry.id, {
        userId, draftKey: key, revision, expiresAt: new Date(entry.deadline).getTime() + 86_400_000,
      });
      client.setQueryData<ChatDeletion[]>(chatDeletionsKey(userId), (entries) => [
        entry, ...(entries ?? []).filter((item) => item.id !== entry.id),
      ]);
      setOpen(false);
      onDeleteScheduled();
    },
  });
  const preview = useQuery({
    queryKey: ["messaging", userId, "deletion-preview", personId],
    queryFn: ({ signal }) => getChatDeletionPreview(personId, signal),
    enabled: open && !!userId,
  });
  const snapshot = preview.isSuccess && !preview.isFetching ? preview.data : undefined;

  function confirmDelete() {
    if (!snapshot || !userId || pending || schedule.isPending) return;
    schedule.mutate({ through: snapshot.through, revision: chatDraftRevision(key) });
  }

  return (
    <>
      <Dropdown align="end">
        <Dropdown.Toggle variant="light" size="sm" aria-label={children ? "Chat options" : `More options for ${name}`}
          className={styles.optionsToggle}>
          <BsThreeDots aria-hidden="true" />
        </Dropdown.Toggle>
        <Dropdown.Menu>
          {children}
          <Dropdown.Item as="button" className="text-danger" disabled={pending}
            onClick={() => { schedule.reset(); setOpen(true); }}>
            Delete chat
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown>
      <Modal show={open} onHide={schedule.isPending ? undefined : () => setOpen(false)} aria-label="Delete chat" centered>
        <Modal.Header closeButton={!schedule.isPending}><Modal.Title>Delete chat?</Modal.Title></Modal.Header>
        <Modal.Body>
          {snapshot ? (
            <p>Remove {snapshot.messageCount} {snapshot.messageCount === 1 ? "message" : "messages"}{snapshot.waitingCount > 0 &&
              ` and ${snapshot.waitingCount} waiting ${snapshot.waitingCount === 1 ? "message" : "messages"}`} from your chat with {name}?</p>
          ) : preview.isError ? (
            <p role="alert">Could not load chat details.{" "}
              <button type="button" className="btn btn-link p-0" onClick={() => void preview.refetch()}>Try again</button>
            </p>
          ) : <p role="status">Loading chat details…</p>}
          {hasDraft && <p>Your unsent draft will also be cleared.</p>}
          {schedule.isError && <p className="text-danger" role="alert">Could not schedule deletion. Try again.</p>}
          <p className="mb-0">{name} will keep their copy.</p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" disabled={schedule.isPending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="danger" disabled={!snapshot || pending || schedule.isPending} onClick={confirmDelete}>
            Delete chat
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
