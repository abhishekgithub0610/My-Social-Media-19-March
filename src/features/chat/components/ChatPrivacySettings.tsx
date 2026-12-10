"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/features/account/store/authStore";
import { useChatPrivacy } from "../hooks/useChatPrivacy";
import ChatAvatar from "./ChatAvatar";

export default function ChatPrivacySettings({ showBlockedUsers = true }: { showBlockedUsers?: boolean }) {
  const userId = useAuthStore((state) => state.user?.id);
  const { privacy, change } = useChatPrivacy(userId);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    if (userId && window.location.hash === "#messaging-privacy") {
      section.current?.scrollIntoView();
    }
  }, [userId]);

  if (!userId) return null;

  return (
    <section ref={section} id="messaging-privacy" aria-labelledby="messaging-privacy-title"
      className="card card-body mb-4" style={{ scrollMarginTop: "6rem" }}>
      <h2 className="h5 mb-3" id="messaging-privacy-title">Messaging privacy</h2>
      {privacy.isPending ? <p role="status" className="mb-0">Loading messaging privacy…</p>
        : privacy.isError && !privacy.data ? <p role="alert" className="mb-0">Could not load messaging privacy.{" "}
          <button type="button" className="btn btn-link p-0" onClick={() => void privacy.refetch()}>Try again</button>
        </p>
          : privacy.data && (
            <>
              <label className="form-label" htmlFor="chat-following-only">Who can message me?</label>
              <select className="form-select w-auto" id="chat-following-only" disabled={change.isPending}
                aria-describedby="chat-privacy-description" value={privacy.data.followingOnly ? "following" : "anyone"}
                onChange={(event) => change.mutate({ kind: "preference", followingOnly: event.target.value === "following" })}>
                <option value="anyone">Anyone</option>
                <option value="following">People I follow</option>
              </select>
              <p id="chat-privacy-description" className="small text-body-secondary mt-2">
                Applies to new conversations. Blocking prevents messages even in existing conversations.
              </p>
              {showBlockedUsers && <h3 className="h6 mt-3">Blocked users</h3>}
              {showBlockedUsers && (privacy.data.blocked.length ? (
                <ul className="list-unstyled mb-0">
                  {privacy.data.blocked.map((person) => (
                    <li key={person.id} className="d-flex align-items-center gap-2 py-2">
                      <ChatAvatar person={person} size={32} />
                      <span className="me-auto">{person.name}</span>
                      <button type="button" className="btn btn-outline-secondary btn-sm" disabled={change.isPending}
                        aria-label={`Unblock ${person.name}`}
                        onClick={() => change.mutate({ kind: "unblock", personId: person.id })}>
                        Unblock
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="small text-body-secondary mb-0">No blocked users.</p>)}
              {change.isError && <p role="alert" className="text-danger small mt-2 mb-0">Could not update messaging privacy. Try again.</p>}
              {change.isSuccess && <p role="status" className="text-success small mt-2 mb-0">
                {change.variables?.kind === "unblock" ? "User unblocked." : "Messaging privacy saved."}
              </p>}
            </>
          )}
    </section>
  );
}
