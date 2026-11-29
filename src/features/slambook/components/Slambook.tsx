"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Container, Form, Modal, Spinner } from "react-bootstrap";
import { BsBook, BsHeart, BsInbox, BsJournal, BsLock, BsPencil, BsPlusLg, BsSend, BsStars } from "react-icons/bs";
import { useAuthStore } from "@/features/account/store/authStore";
import { readCovers } from "../covers";
import { useNotebook } from "../hooks/useNotebook";
import type { Book, Invitation, NotebookAction, Person } from "../types";
import BookEditor from "./BookEditor";
import { BookCover, CoverArt, ResponseKeepsake } from "./BookPreview";
import { ResponseForm, SendForm } from "./InvitationForms";
import styles from "./slambook.module.css";

const sections = {
  books: ["My Slambooks", BsBook],
  received: ["Received Requests", BsInbox],
  sent: ["Sent Requests", BsSend],
  completed: ["Completed Responses", BsHeart],
  drafts: ["Drafts", BsPencil],
} as const;
type Section = keyof typeof sections;
type Panel =
  | { type: "edit"; book: Book; recipientId?: string }
  | { type: "choose"; recipientId: string }
  | { type: "send"; book: Book; recipientId?: string }
  | { type: "invitation"; item: Invitation }
  | { type: "submitted"; item: Invitation }
  | { type: "remind"; item: Invitation }
  | { type: "followUp"; item: Invitation }
  | { type: "followUpRecipients"; book: Book }
  | { type: "revise"; item: Invitation }
  | { type: "privacy" }
  | { type: "block"; item: Invitation; person: Person }
  | { type: "confirm"; item: Invitation; action: "cancel" | "decline" };

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const displayDate = (value: string) => date.format(new Date(value));
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function responseReceipt(item: Invitation) {
  if (item.responseReadAt) return "Read " + dateTime.format(new Date(item.responseReadAt));
  return item.responseEditUntil ? "Unread" : "Read status unavailable";
}

function canRevise(item: Invitation, now: number) {
  return item.status === "completed" && !item.responseReadAt && Boolean(item.responseEditUntil &&
    now < Date.parse(item.responseEditUntil));
}

function Loading() {
  return <div role="status" className="placeholder-glow p-4">
    <span className="visually-hidden">Loading slambooks</span>
    <span className="placeholder col-7 mb-3" aria-hidden />
    <span className="placeholder col-12 mb-2" aria-hidden />
    <span className="placeholder col-9" aria-hidden />
  </div>;
}

function Avatar({ person }: { person: Person }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const avatar = person.avatar && apiUrl ? new URL(person.avatar, new URL(apiUrl, window.location.origin)).href : person.avatar;
  return avatar ? <Image src={avatar} alt="" width={36} height={36} className={styles.avatar} unoptimized /> :
    <span className={styles.avatar} aria-hidden>{person.name.slice(0, 1)}</span>;
}

function Notebook({ actorId, initialSection }: { actorId: string; initialSection: Section }) {
  const [section, setSection] = useState<Section>(initialSection);
  const [panel, setPanel] = useState<Panel>();
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("all");
  const [notice, setNotice] = useState("");
  const [legacyCovers] = useState(() => readCovers(actorId));
  const [now, setNow] = useState(Date.now);
  const { books: booksQuery, invitations: invitationsQuery, contacts, detail, privacy, followUp, change } = useNotebook(
    actorId, panel?.type === "invitation" ? panel.item.id : undefined, panel?.type === "send", panel?.type === "privacy",
    panel?.type === "followUp" ? panel.item.id : undefined,
  );
  const editDeadline = panel?.type === "revise" ? panel.item.responseEditUntil : detail.data?.responseEditUntil;
  useEffect(() => {
    if (!editDeadline) return;
    const remaining = Date.parse(editDeadline) - Date.now();
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [editDeadline]);

  const books = booksQuery.data ?? [];
  const invitations = invitationsQuery.data ?? [];
  const lists = section === "drafts" ? [booksQuery, invitationsQuery] : [section === "books" ? booksQuery : invitationsQuery];
  const listError = lists.find((query) => query.isError);
  const listLoading = lists.some((query) => query.isPending);
  const isActor = (id: string) => id.toLowerCase() === actorId.toLowerCase();
  const received = invitations.filter((item) => isActor(item.recipient.id));
  const sent = invitations.filter((item) => isActor(item.sender.id));
  const followUpInvitations = sent.filter((item) => !item.followUpToId &&
    (item.status === "pending" || item.status === "completed"));
  const hasWaitingReminder = sent.some((item) => item.reminderAvailableAt && Date.parse(item.reminderAvailableAt) > now);
  useEffect(() => {
    if (!hasWaitingReminder) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [hasWaitingReminder]);
  const completed = invitations.filter(({ status }) => status === "completed");
  const answerDrafts = received.filter((item) => item.status === "pending" && item.draftSavedAt);
  const drafts = books.filter(({ status }) => status === "draft");
  const ready = books.filter(({ status }) => status === "ready");
  const pending = received.filter(({ status }) => status === "pending").length;
  const latest = received[0];
  const counts = { books: ready.length, received: pending, sent: sent.length, completed: completed.length, drafts: drafts.length + answerDrafts.length };
  const matchingCompleted = completed.filter((item) => {
    const inbound = isActor(item.recipient.id);
    const other = inbound ? item.sender : item.recipient;
    return (direction === "all" || (direction === "mine") === inbound) &&
      [other.name, item.title].some((value) => value.toLowerCase().includes(search.trim().toLowerCase()));
  });

  function open(next: Panel) {
    change.reset();
    setPanel(next);
  }
  function create(recipientId?: string) {
    open({ type: "edit", recipientId, book: { id: "", title: "", description: "", questions: [], status: "draft" } });
  }
  function commit(action: NotebookAction, message: string, next: Section, nextPanel?: Panel) {
    if (change.isPending) return;
    change.mutate(action, { onSuccess: (result) => {
      if (action.type === "save" && action.book.status === "ready" && panel?.type === "edit" &&
          panel.recipientId && typeof result === "object" && "questions" in result && "title" in result) {
        setPanel({ type: "send", book: { ...action.book, id: result.id, version: result.version }, recipientId: panel.recipientId });
      } else {
        setPanel(nextPanel);
      }
      setNotice(message);
      setSection(next);
    } });
  }

  function bookCard(book: Book) {
    return <article key={book.id} className={styles.card}>
      <CoverArt cover={book.cover ?? legacyCovers[book.id] ?? "woodland"} />
      <h3>{book.title}</h3>
      {book.description && <p>{book.description}</p>}
      <div className={styles.cardFooter}>
        <small>{book.questions.length} questions</small>
        <div className="d-flex flex-wrap gap-2">
          <Button size="sm" variant="outline-secondary" onClick={() => open({ type: "edit", book })}>{book.status === "draft" ? "Resume editing" : "Edit"}</Button>
          {book.status === "ready" && <Button size="sm" variant="outline-primary" onClick={() => open({ type: "send", book })}>Invite friends</Button>}
          <Button size="sm" variant="outline-primary" onClick={() => open({ type: "followUpRecipients", book })}>
            Send follow-up questions
          </Button>
        </div>
      </div>
    </article>;
  }

  function followUpAction(item: Invitation, size?: "sm") {
    if (!isActor(item.sender.id) || item.followUpToId ||
        (item.status !== "pending" && item.status !== "completed")) return null;
    return <Button size={size} variant="outline-primary" disabled={change.isPending}
      onClick={() => open({ type: "followUp", item })}>Send follow-up questions</Button>;
  }

  function invitationCard(item: Invitation) {
    const inbound = isActor(item.recipient.id);
    const other = inbound ? item.sender : item.recipient;
    const reminderAt = Date.parse(item.reminderAvailableAt ?? "");
    return <article key={item.id} className={styles.card}>
      <div className="d-flex align-items-center gap-2 mb-3">
        <Avatar person={other} />
        <div className="flex-grow-1"><strong>{other.name}</strong><div className="small">{inbound ? "From" : "To"} · {displayDate(item.submittedAt ?? item.sentAt)}</div></div>
        <Badge bg={item.status === "completed" ? "success" : "secondary"} className={styles.statusStamp}>{item.status}</Badge>
      </div>
      <h3>{item.title}</h3>
      {item.followUpToId && <p className="small fw-semibold">Follow-up questions</p>}
      {item.cover && <CoverArt cover={item.cover} />}
      {item.description && <p>{item.description}</p>}
      {item.message && <blockquote className={styles.note}>{item.message}</blockquote>}
      {inbound && item.status === "completed" && <p className="small text-body-secondary">{responseReceipt(item)}</p>}
      <div className={styles.cardFooter}>
        <small>{item.questionCount} questions</small>
        <div className="d-flex flex-wrap gap-2">
          {followUpAction(item, "sm")}
          {!inbound && item.status === "pending" && Number.isFinite(reminderAt) &&
            (reminderAt <= now ? <Button size="sm" variant="outline-primary" onClick={() => open({ type: "remind", item })}>
              Send reminder
            </Button> : <span className="small align-self-center">Reminder available {dateTime.format(reminderAt)}</span>)}
          <Button size="sm" variant="outline-primary" onClick={() => open({ type: "invitation", item })}>
            {item.status === "completed" ? "Read response" : inbound && item.status === "pending" ? "Open invitation" : "View details"}
          </Button>
        </div>
      </div>
    </article>;
  }

  const cards = section === "books" ? ready.map(bookCard) : section === "drafts" ? [...drafts.map(bookCard), ...answerDrafts.map(invitationCard)] :
    (section === "received" ? received : section === "sent" ? sent : matchingCompleted).map(invitationCard);
  const detailItem = detail.data;
  const listedItem = detailItem && received.find(({ id }) => id === detailItem.id);
  const item = detailItem && { ...detailItem, responseReadAt: detailItem.responseReadAt ?? listedItem?.responseReadAt };
  const original = item?.followUpToId ? invitations.find(({ id }) => id === item.followUpToId) : undefined;
  const followUpRecipients = panel?.type === "followUpRecipients" ?
    followUpInvitations.filter(({ bookId }) => bookId.toLowerCase() === panel.book.id.toLowerCase()) : [];
  const editing = panel?.type === "revise" ? panel.item : undefined;
  const currentEditing = editing && received.find(({ id }) => id === editing.id);
  const editingAllowed = editing && canRevise(currentEditing ?? editing, now);
  const modalTitle = panel?.type === "edit" ? "Edit slambook" : panel?.type === "send" ? `Invite friends · ${panel.book.title}` :
    panel?.type === "revise" ? `Edit response · ${panel.item.title}` :
    panel?.type === "submitted" ? "Answers sent!" :
    panel?.type === "remind" ? "Send a reminder?" :
    panel?.type === "followUp" ? "Send follow-up questions" :
    panel?.type === "followUpRecipients" ? "Choose a follow-up recipient" :
    panel?.type === "privacy" ? "Slambook privacy" : panel?.type === "block" ? `Block ${panel.person.name}?` :
    panel?.type === "choose" ? "Choose a slambook to send" : panel?.type === "confirm" ?
      panel.action === "cancel" ? "Cancel this invitation?" : "Decline this invitation?" : panel?.item.title;
  const ModalIcon = panel?.type === "privacy" || panel?.type === "block" ? BsLock :
    panel?.type === "send" || panel?.type === "choose" || panel?.type === "remind" ||
    panel?.type === "followUp" || panel?.type === "followUpRecipients" ? BsSend :
    panel?.type === "edit" || panel?.type === "revise" ? BsPencil :
    panel?.type === "submitted" || (panel?.type === "invitation" && item?.status === "completed") ? BsHeart : BsInbox;

  return <>
    <div className={styles.demo}>
      <Link href="/feed" className="text-decoration-none">← Back to feed</Link>
      <Button variant="outline-secondary" size="sm" onClick={() => open({ type: "privacy" })}>Slambook privacy</Button>
    </div>
    <section className={styles.hero} aria-labelledby="slambook-title-heading">
      <div className={styles.heroContent}>
        <h1 id="slambook-title-heading">Slambook</h1>
        <p>Make a little book of questions, share it with a friend, and keep the stories they write back.</p>
        <Button className={styles.createButton} onClick={() => create()}>
          <span className={styles.createIcon}><BsPlusLg aria-hidden /></span>
          Create new slambook
          <BsStars className={styles.createStars} aria-hidden />
        </Button>
      </div>
      <div className={styles.heroArt}>
        <Image src="/slambook/woodland-friends.webp" alt="" fill sizes="(max-width: 700px) 100vw, 55vw" priority />
      </div>
    </section>
    <aside className={styles.activity} aria-label="Slambook activity">
      {invitationsQuery.data && <>
        <span><BsInbox aria-hidden /> {pending} pending {pending === 1 ? "invitation" : "invitations"}</span>
        <span><BsHeart aria-hidden /> {completed.length} completed</span>
      </>}
      {latest && <button type="button" onClick={() => open({ type: "invitation", item: latest })}>Latest from {latest.sender.name} <span aria-hidden>→</span></button>}
    </aside>

    <nav aria-label="Slambook sections" className={styles.navigation}>
      {Object.entries(sections).map(([key, [label, Icon]]) => <button key={key} type="button" data-section={key}
        aria-current={key === section ? "page" : undefined} onClick={() => setSection(key as Section)}>
        <span className={styles.tabIcon}><Icon aria-hidden /></span>
        <span className={styles.tabLabel}>{label}</span>
        <span className={styles.tabCount}>{counts[key as Section]}</span>
      </button>)}
    </nav>
    {notice && <Alert variant="success" dismissible onClose={() => setNotice("")} role="status">{notice}</Alert>}

    <section className={styles.collection} aria-labelledby="slambook-section">
      <h2 id="slambook-section" className={styles.sectionTitle}>{sections[section][0]}</h2>
      {section === "completed" && <div className={styles.filters}>
        <Form.Control type="search" aria-label="Search by friend or slambook" placeholder="Search by friend or slambook"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <Form.Select aria-label="Response direction" value={direction} onChange={(e) => setDirection(e.target.value)}>
          <option value="all">All responses</option><option value="friends">From friends</option><option value="mine">My submissions</option>
        </Form.Select>
      </div>}
      {listError && <Alert variant="danger">
        {listError.error?.message ?? "Could not load this section."}{" "}
        <Button size="sm" variant="outline-danger" onClick={() => {
          for (const query of lists) if (query.isError) void query.refetch();
        }}>Try again</Button>
      </Alert>}
      {cards.length ? <div className={styles.grid}>{cards}</div> : listLoading ? <Loading /> : !listError && <div className={styles.empty}>
        <span className={styles.emptyIcon}><BsJournal aria-hidden /><BsStars className={styles.emptyStars} aria-hidden /></span>
        <p>{section === "completed" && (search || direction !== "all") ? "No responses match these filters." : {
          books: "Your ready-to-send slambooks will appear here.",
          drafts: "Saved slambooks and partially answered invitations will appear here.",
          received: "Invitations from friends will appear here.",
          sent: "Invitations you send will appear here.",
          completed: "Submitted answers will appear here.",
        }[section]}</p>
        {section === "books" && <Button variant="outline-primary" size="sm" onClick={() => create()}>Start a slambook</Button>}
      </div>}
    </section>

    <Modal show={Boolean(panel)} onHide={() => !change.isPending && setPanel(undefined)} size="lg" scrollable dialogClassName={styles.dialog}
      backdrop={change.isPending ? "static" : true} keyboard={!change.isPending} aria-labelledby="notebook-modal-title">
      <Modal.Header className={styles.modalCover} data-panel={panel?.type} closeButton={!change.isPending}>
        <span className={styles.modalSticker} aria-hidden><ModalIcon /></span>
        <Modal.Title id="notebook-modal-title" as="h2">{modalTitle}</Modal.Title>
      </Modal.Header>
      <Modal.Body aria-busy={change.isPending}>
        {change.isError && <Alert variant="danger">{change.error.message}</Alert>}
        {panel?.type === "edit" && <BookEditor key={panel.book.id} initial={panel.book}
          initialCover={panel.book.cover ?? legacyCovers[panel.book.id] ?? "woodland"} busy={change.isPending}
          save={(book) => commit(
            { type: "save", book },
            book.status === "draft" ? "Slambook draft saved." : "Slambook ready to send.",
            book.status === "draft" ? "drafts" : "books",
          )} />}
        {panel?.type === "choose" && <div className="d-flex flex-column align-items-start gap-2">
          {ready.map((book) => <Button key={book.id} variant="outline-primary" onClick={() => open({ type: "send", book, recipientId: panel.recipientId })}>{book.title}</Button>)}
          <Button variant={ready.length ? "link" : "primary"} onClick={() => create(panel.recipientId)}>Create a slambook</Button>
        </div>}
        {panel?.type === "submitted" && <div className={styles.preview}>
          <BookCover title={panel.item.title} description={panel.item.description} cover={panel.item.cover ?? "woodland"}>
            <p role="status">Your answers were sent to {panel.item.sender.name}.</p>
          </BookCover>
          <div className={styles.previewNavigation}>
            <Button variant="outline-secondary" onClick={() => setPanel(undefined)}>Done</Button>
            <Button onClick={() => open({ type: "choose", recipientId: panel.item.sender.id })}>
              <BsSend aria-hidden /> Send a slambook back
            </Button>
          </div>
        </div>}
        {panel?.type === "remind" && <>
          <p>{panel.item.recipient.name} will get a notification about <strong>{panel.item.title}</strong>.</p>
          <Button disabled={change.isPending}
            onClick={() => commit({ type: "remind", invitationId: panel.item.id }, "Reminder sent.", "sent")}>
            {change.isPending ? "Sending…" : "Send reminder"}
          </Button>
        </>}
        {panel?.type === "followUpRecipients" && (panel.book.status === "draft" ?
          <p className="mb-0">Save this Slambook as ready before sending follow-up questions.</p> :
          invitationsQuery.isPending ? <Loading /> : invitationsQuery.isError ? <Alert variant="danger">
            {invitationsQuery.error.message} <Button size="sm" variant="outline-danger" onClick={() => void invitationsQuery.refetch()}>Try again</Button>
          </Alert> : followUpRecipients.length ? <div className="d-grid gap-2">
            {followUpRecipients.map((invitation) => <Button key={invitation.id} variant="outline-primary"
              onClick={() => open({ type: "followUp", item: invitation })}>{invitation.recipient.name}</Button>)}
          </div> : <p className="mb-0">Follow-ups are available for friends with a pending or completed invitation to this Slambook.</p>)}
        {panel?.type === "followUp" && (followUp.isPending ? <Loading /> : followUp.isError ? <Alert variant="danger">
          {followUp.error.message} <Button size="sm" variant="outline-danger" onClick={() => void followUp.refetch()}>Try again</Button>
        </Alert> : followUp.data.questions.length ? <div className={styles.preview}>
          <p className="mb-0">These new questions from <strong>{panel.item.title}</strong> will go to {panel.item.recipient.name}.</p>
          <ol className="mb-0">
            {followUp.data.questions.map((question) => <li key={question.id}>{question.prompt}</li>)}
          </ol>
          <div className="d-flex">
            <Button disabled={change.isPending || followUp.isFetching} onClick={() => commit({
              type: "followUp", invitationId: panel.item.id, bookVersion: followUp.data.bookVersion,
              questionIds: followUp.data.questions.map(({ id }) => id),
            }, "Follow-up questions sent.", "sent")}>Send follow-up</Button>
          </div>
        </div> : <p>There are no new questions to send to {panel.item.recipient.name}.</p>)}
        {panel?.type === "send" && (contacts.isPending ? <Loading /> : contacts.isError ? <Alert variant="danger">
          {contacts.error.message} <Button size="sm" variant="outline-danger" onClick={() => void contacts.refetch()}>Try again</Button>
        </Alert> : <SendForm key={panel.book.id} contacts={contacts.data} preselected={panel.recipientId}
          unavailable={new Set(sent.filter((entry) => entry.bookId === panel.book.id && ["pending", "completed"].includes(entry.status)).map(({ recipient }) => recipient.id))}
          busy={change.isPending} send={(recipientIds, message, key) => commit(
            { type: "send", bookId: panel.book.id, recipientIds, message, key }, "Invitation sent.", "sent")} />)}
        {panel?.type === "invitation" && detail.isPending && <Loading />}
        {panel?.type === "invitation" && detail.isError && <Alert variant="danger">
          {detail.error.message} <Button size="sm" variant="outline-danger" onClick={() => void detail.refetch()}>Try again</Button>
        </Alert>}
        {panel?.type === "invitation" && item && <>
          {item.followUpToId && <p className="small fw-semibold">Follow-up questions</p>}
          {item.status !== "completed" && (item.status !== "pending" || !isActor(item.recipient.id)) &&
            <p className="mb-1">{item.description}</p>}
          <p className="small text-body-secondary">{item.sender.name} invited {item.recipient.name} on {displayDate(item.sentAt)} · {item.questionCount} questions · {item.status}</p>
          {item.message && <blockquote className={styles.note}>{item.message}</blockquote>}
          {item.status === "completed" && <>
            <p className="small"><BsLock aria-hidden /> Private memory · Answered by {item.recipient.name} on {displayDate(item.submittedAt ?? item.sentAt)}</p>
            {isActor(item.recipient.id) && <p className="small" role="status">{responseReceipt(item)}</p>}
            {item.responseEditedAt && <p className="small text-body-secondary">Edited {dateTime.format(new Date(item.responseEditedAt))}</p>}
            <ResponseKeepsake key={item.id} item={item} />
            {isActor(item.recipient.id) && canRevise(item, now) && <Button className="mt-3" variant="outline-primary"
              onClick={() => open({ type: "revise", item })}>Edit response</Button>}
          </>}
          {item.status === "pending" && isActor(item.recipient.id) && <ResponseForm key={item.id} item={item}
            busy={change.isPending}
            save={(answers, submit, version, draftQuestion) => commit({ type: submit ? "submit" : "draft", invitationId: item.id, answers, version, draftQuestion },
              submit ? "" : "Answer draft saved.", submit ? "completed" : "drafts",
              submit ? { type: "submitted", item } : undefined)} />}
          <div className="d-flex flex-wrap gap-2 mt-3">
            {followUpAction(item)}
            {original && <Button variant="outline-secondary" disabled={change.isPending}
              onClick={() => open({ type: "invitation", item: original })}>Open original invitation</Button>}
            {item.status === "pending" && <Button variant="outline-danger" disabled={change.isPending}
              onClick={() => open({ type: "confirm", item, action: isActor(item.sender.id) ? "cancel" : "decline" })}>
              {isActor(item.sender.id) ? "Cancel invitation" : "Decline invitation"}
            </Button>}
            {isActor(item.recipient.id) && <Button variant="outline-primary" disabled={change.isPending}
              onClick={() => open({ type: "choose", recipientId: item.sender.id })}>Send a slambook back</Button>}
            <Button variant="outline-secondary" disabled={change.isPending}
              onClick={() => open({ type: "block", item, person: isActor(item.sender.id) ? item.recipient : item.sender })}>
              Block Slambook invitations
            </Button>
          </div>
        </>}
        {editing && <>
          <p className="small text-body-secondary">You can resend an edited response within 30 minutes of submitting it while it is unread.</p>
          {!editingAllowed && <Alert variant="warning">This response has been read or its editing window has ended.</Alert>}
          <ResponseForm key={editing.id} item={editing} busy={change.isPending || !editingAllowed} revising
            save={(answers, _submit, version) => commit(
              { type: "revise", invitationId: editing.id, answers, version },
              "Edited response sent.", "completed",
            )} />
          <Button className="mt-3" variant="outline-secondary" disabled={change.isPending}
            onClick={() => open({ type: "invitation", item: editing })}>Back to response</Button>
        </>}
        {panel?.type === "confirm" && <>
          <p>{panel.action === "cancel" ? "The recipient will no longer be able to answer." : "The sender will see that you declined. Any saved answers for this invitation will be cleared."}</p>
          <div className="d-flex gap-2">
            <Button variant="outline-secondary" disabled={change.isPending} onClick={() => open({ type: "invitation", item: panel.item })}>Go back</Button>
            <Button variant="danger" disabled={change.isPending} onClick={() => commit(
              { type: panel.action, invitationId: panel.item.id, version: panel.item.version },
              panel.action === "cancel" ? "Invitation cancelled." : "Invitation declined.",
              panel.action === "cancel" ? "sent" : "received")}>
              {change.isPending ? <Spinner size="sm" aria-label="Saving" /> : panel.action === "cancel" ? "Cancel invitation" : "Decline invitation"}
            </Button>
          </div>
        </>}
        {panel?.type === "block" && <>
          <p>Blocking {panel.person.name} prevents new Slambook invitations between you and closes any pending ones.</p>
          <div className="d-flex gap-2">
            <Button variant="outline-secondary" disabled={change.isPending} onClick={() => open({ type: "invitation", item: panel.item })}>Go back</Button>
            <Button variant="danger" disabled={change.isPending} onClick={() => commit(
              { type: "block", userId: panel.person.id }, `Blocked Slambook invitations with ${panel.person.name}.`, section,
            )}>Block invitations</Button>
          </div>
        </>}
        {panel?.type === "privacy" && (privacy.isPending ? <Loading /> : privacy.isError ? <Alert variant="danger">
          {privacy.error.message} <Button size="sm" variant="outline-danger" onClick={() => void privacy.refetch()}>Try again</Button>
        </Alert> : <>
          <Form.Check type="switch" role="switch" id="slambook-accept-invitations" label="Accept Slambook invitations"
            checked={privacy.data.acceptInvitations} disabled={change.isPending}
            onChange={(event) => commit({ type: "preference", acceptInvitations: event.target.checked }, "Slambook privacy updated.", section, panel)} />
          <h3 className="h6 mt-4">Blocked people</h3>
          {privacy.data.blocked.length ? <ul className="list-unstyled mb-0">
            {privacy.data.blocked.map((person) => <li key={person.id} className="d-flex gap-3 align-items-center my-2">
              <span>{person.name}</span>
              <Button size="sm" variant="outline-secondary" disabled={change.isPending} onClick={() => commit(
                { type: "unblock", userId: person.id }, `Unblocked ${person.name} for Slambook.`, section, panel,
              )}>Unblock</Button>
            </li>)}
          </ul> : <p className="mb-0">No blocked people.</p>}
        </>)}
      </Modal.Body>
    </Modal>
  </>;
}

export default function Slambook({ section }: { section?: string } = {}) {
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.isHydrated);
  const initialSection = section === "received" || section === "sent" || section === "completed"
    ? section : "books";
  return <Container fluid className={styles.shell}>
    {!hydrated ? <Loading /> : user ? <Notebook key={`${user.id}:${initialSection}`} actorId={user.id} initialSection={initialSection} /> :
      <Alert variant="info"><Link href="/sign-in">Sign in</Link> to open your slambook.</Alert>}
  </Container>;
}
