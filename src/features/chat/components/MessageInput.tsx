"use client";

import { isAxiosError } from "axios";
import type { FormEvent } from "react";
import { FaPaperPlane } from "react-icons/fa";
import { CHAT_CHARACTER_LIMIT } from "../types/chat";
import { emptyDraft, useChatDrafts } from "../hooks/useChatDrafts";

export default function MessageInput({ draftKey, usedCharacters, onChooseMessage, send }: {
  draftKey: string;
  usedCharacters: number;
  onChooseMessage?: () => void;
  send: (text: string, requestId: string) => Promise<unknown>;
}) {
  const available = Math.max(0, CHAT_CHARACTER_LIMIT - usedCharacters);
  const { text, sending, error, retryable, requiresSpace } = useChatDrafts((state) => state.drafts[draftKey] ?? emptyDraft);
  const excess = text.trim().length - available;
  const tooLong = excess > 0;
  const showCapacityHelp = tooLong && !sending;
  const setDraft = useChatDrafts((state) => state.setDraft);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = useChatDrafts.getState().drafts[draftKey] ?? emptyDraft;
    const content = current.text.trim();
    if ((current.error && !current.retryable) ||
        (content.length > available && (!current.retryable || current.requiresSpace)) ||
        current.sending || !content || content.length > CHAT_CHARACTER_LIMIT) return;

    const requestId = current.requestId ?? crypto.randomUUID();
    setDraft(draftKey, { text: current.text, requestId, sending: true });
    try {
      await send(content, requestId);
      setDraft(draftKey, emptyDraft);
    } catch (error) {
      const response = isAxiosError(error) ? error.response : undefined;
      const chatFull = response?.data?.code === "chat_full";
      const uncertain = !response || response.status >= 500;
      const canRetry = uncertain || response?.status === 429 || chatFull;
      let message = uncertain ? "Send status could not be confirmed." : "Message could not be sent.";
      if (chatFull) message = "This message exceeds the space available in your chat.";
      else if (response?.status === 429) message = "Too many messaging requests. Try again shortly.";
      else if (response?.status === 404) message = "This conversation is unavailable.";
      setDraft(draftKey, { text: current.text, requestId, error: message, retryable: canRetry,
        requiresSpace: chatFull || response?.status === 429 });
    }
  }

  return (
    <form className="border-top p-3 p-lg-4" onSubmit={submit}>
      {showCapacityHelp && (
        <p id="direct-message-limit" className="small text-danger mb-2" role="status">
          {text.trim().length > CHAT_CHARACTER_LIMIT
            ? "This message exceeds the 10,000-character chat limit. Shorten it to send."
            : `Shorten this message or free ${excess.toLocaleString()} more ${excess === 1 ? "character" : "characters"} to send it.`}
        </p>
      )}
      {showCapacityHelp && text.trim().length <= CHAT_CHARACTER_LIMIT && onChooseMessage && (
        <button type="button" className="btn btn-link btn-sm p-0 mb-2" onClick={onChooseMessage}>
          Choose a message to delete
        </button>
      )}
      {error && (
        <div className="border rounded p-2 mb-2" aria-label="Message with a send error" role="group">
          <p className="mb-1 text-break" style={{ whiteSpace: "pre-wrap" }}>{text}</p>
          <p className="small text-danger mb-1" role="alert">{error}</p>
          <div className="d-flex gap-3">
            {retryable && <button className="btn btn-link btn-sm p-0" type="submit"
              disabled={tooLong && requiresSpace}>Retry</button>}
            <button className="btn btn-link btn-sm p-0" type="button"
              onClick={() => setDraft(draftKey, retryable && !requiresSpace ? emptyDraft : { text })}>
              {retryable && !requiresSpace ? "Dismiss" : "Edit draft"}
            </button>
          </div>
        </div>
      )}
      <div className="d-flex align-items-start gap-2">
        <div className="flex-grow-1">
          <label className="visually-hidden" htmlFor="direct-message">Message</label>
          <textarea id="direct-message" className="form-control" rows={1}
            aria-describedby={showCapacityHelp ? "direct-message-limit" : undefined}
            placeholder="Type a message"
            value={error ? "" : text} readOnly={sending} disabled={!!error}
            onChange={(event) => setDraft(draftKey, { text: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
        </div>
        <button className="btn btn-primary" type="submit" aria-label="Send message"
          disabled={tooLong || sending || !!error || !text.trim()}>
          <FaPaperPlane aria-hidden="true" />
        </button>
      </div>
      <div className="d-flex justify-content-between gap-2 mt-2 small text-body-secondary">
        {!error && !showCapacityHelp && <span>Enter to send · Shift+Enter for a new line</span>}
      </div>
    </form>
  );
}
