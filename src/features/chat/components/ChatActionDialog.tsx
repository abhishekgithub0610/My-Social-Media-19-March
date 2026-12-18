"use client";

import { useEffect, useState } from "react";
import { Button, Form, Modal } from "react-bootstrap";
import { ReportReason } from "@/features/post/services/postApi";
import { chatReportReasons } from "../chatReportReasons";
import type { ChatMessageAction } from "../hooks/useChat";
import type { ChatMessage } from "../types/chat";
import { CHAT_CHARACTER_LIMIT } from "../types/chat";

export type ChatDialog =
  | { kind: "delete"; position: number; deleteForEveryoneUntil?: number }
  | { kind: "make-room" }
  | { kind: "block" }
  | { kind: "report" };

const labels = { delete: "Delete message", "make-room": "Make room", block: "Block user", report: "Report message" };

export default function ChatActionDialog({ action, person, received, messages, waitingCount, waitingLengths, onClose, onSubmit }: {
  action: ChatDialog;
  person: { id: string; name: string };
  received: ChatMessage[];
  messages: ChatMessage[];
  waitingCount: number;
  waitingLengths: number[];
  onClose: () => void;
  onSubmit: (action: ChatMessageAction) => Promise<void>;
}) {
  const [position, setPosition] = useState(received.at(-1)?.position);
  const [reason, setReason] = useState(ReportReason.Spam);
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const deleteForEveryoneUntil = action.kind === "delete" ? action.deleteForEveryoneUntil : undefined;
  const [canDeleteForEveryone, setCanDeleteForEveryone] = useState(
    () => deleteForEveryoneUntil !== undefined && Date.now() <= deleteForEveryoneUntil,
  );
  useEffect(() => {
    if (deleteForEveryoneUntil === undefined) return;
    const timer = window.setTimeout(() => setCanDeleteForEveryone(false),
      Math.max(0, deleteForEveryoneUntil - Date.now() + 1));
    return () => window.clearTimeout(timer);
  }, [deleteForEveryoneUntil]);
  const [selected, setSelected] = useState<number[]>([]);
  const visiblePositions = new Set(messages.map((message) => message.position));
  const positions = selected.filter((entry) => visiblePositions.has(entry));
  const selectedPositions = new Set(positions);
  const available = CHAT_CHARACTER_LIMIT - messages.reduce((total, message) => total + message.text.length, 0);
  const freed = messages.reduce((total, message) =>
    selectedPositions.has(message.position) ? total + message.text.length : total, 0);
  let revealCount = 0;
  let space = available + freed;
  for (const length of waitingLengths) {
    if (length > space) break;
    space -= length;
    revealCount++;
  }
  const nextLength = waitingLengths[revealCount];
  const additionalSpace = nextLength === undefined ? 0 : Math.max(0, nextLength - space);

  function selectOldest() {
    let queueSize = 0;
    for (const length of waitingLengths) {
      if (queueSize + length > CHAT_CHARACTER_LIMIT) break;
      queueSize += length;
    }
    const target = queueSize - available;
    let removed = 0;
    const oldest: number[] = [];
    for (const message of messages) {
      if (removed >= target) break;
      oldest.push(message.position);
      removed += message.text.length;
    }
    setSelected(oldest);
  }
  const canReport = position !== undefined && received.some((message) => message.position === position);

  async function submit(forEveryone = false) {
    if (pending) return;
    const personId = person.id;
    let request: ChatMessageAction;
    if (action.kind === "report") {
      if (!canReport || position === undefined) return;
      request = { kind: "report", personId, position, reason, description };
    } else if (action.kind === "make-room") {
      if (!positions.length) return;
      request = { kind: "make-room", personId, positions };
    } else if (action.kind === "delete") {
      request = { kind: "delete", personId, position: action.position, forEveryone };
    } else {
      request = { ...action, personId };
    }

    setPending(true);
    setFailed(false);
    try {
      await onSubmit(request);
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal show onHide={pending ? undefined : onClose} aria-labelledby="chat-action-title" centered
      scrollable={action.kind === "make-room"}>
      <Modal.Header closeButton={!pending}>
        <Modal.Title id="chat-action-title">{labels[action.kind]}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {action.kind === "make-room" && (
          <fieldset disabled={pending}>
            <legend className="fs-6">Select messages to remove from your view.</legend>
            {waitingCount > 0 && (
              <Button type="button" variant="outline-secondary" size="sm" className="mb-2"
                disabled={messages.length === 0 || waitingLengths.length === 0 || pending}
                onClick={selectOldest}>
                Select oldest
              </Button>
            )}
            <p className="small text-body-secondary" role="status">
              {positions.length === 0
                ? `${waitingCount} ${waitingCount === 1 ? "message is" : "messages are"} waiting.`
                : `Remove ${positions.length} ${positions.length === 1 ? "message" : "messages"} to reveal ${revealCount} of ${waitingCount} waiting ${waitingCount === 1 ? "message" : "messages"}.`}
              {additionalSpace > 0 && (
                <span className="d-block">Free {additionalSpace.toLocaleString()} more {additionalSpace === 1 ? "character" : "characters"} to reveal the next waiting message.</span>
              )}
            </p>
            {messages.map((message) => (
              <Form.Check key={message.position} id={`remove-message-${message.position}`} className="mb-2"
                checked={selectedPositions.has(message.position)}
                label={<span className="text-break">{message.text} <small className="text-body-secondary">
                  {new Date(message.sentAt).toLocaleString()}
                </small></span>}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((current) => checked ? [...current, message.position]
                    : current.filter((entry) => entry !== message.position));
                }} />
            ))}
          </fieldset>
        )}
        {action.kind === "delete" && (
          <p className="mb-0" role="status">{canDeleteForEveryone
            ? "Choose whether to remove this message from your chat or from both chats."
            : deleteForEveryoneUntil !== undefined
              ? "The 60-hour window has expired. You can still delete this message for yourself."
              : "Remove this message from your chat?"}</p>
        )}
        {action.kind === "block" && (
          <p className="mb-0">Block {person.name}? This prevents new messages and hides the conversation for both of you.</p>
        )}
        {action.kind === "report" && (
          <fieldset disabled={pending}>
            <Form.Group controlId="chat-report-message" className="mb-3">
              <Form.Label>Message</Form.Label>
              <Form.Select value={position ?? ""} onChange={(event) => setPosition(Number(event.target.value))}>
                {!canReport && <option value="">Select a message</option>}
                {received.map((message) => (
                  <option key={message.position} value={message.position}>
                    {new Date(message.sentAt).toLocaleString()} · {message.text}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
            <Form.Group controlId="chat-report-reason" className="mb-3">
              <Form.Label>Reason</Form.Label>
              <Form.Select value={reason} onChange={(event) => setReason(Number(event.target.value))}>
                {chatReportReasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Form.Select>
            </Form.Group>
            <Form.Group controlId="chat-report-description">
              <Form.Label>Additional context (optional)</Form.Label>
              <Form.Control as="textarea" maxLength={500} value={description}
                onChange={(event) => setDescription(event.target.value)} />
            </Form.Group>
          </fieldset>
        )}
        {failed && <p className="text-danger mb-0 mt-3" role="alert">Could not complete this action. Try again.</p>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" disabled={pending} onClick={onClose}>Cancel</Button>
        {canDeleteForEveryone && (
          <Button variant="outline-danger" disabled={pending} onClick={() => void submit(true)}>
            Delete for everyone
          </Button>
        )}
        <Button variant={action.kind === "report" ? "primary" : "danger"}
          disabled={pending || (action.kind === "report" && !canReport) || (action.kind === "make-room" && !positions.length)}
          onClick={() => void submit()}>
          {action.kind === "report" ? "Submit report" : action.kind === "make-room" ? "Remove selected messages"
            : action.kind === "delete" ? "Delete for me" : labels[action.kind]}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
