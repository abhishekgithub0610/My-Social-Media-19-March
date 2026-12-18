"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Dropdown } from "react-bootstrap";
import { BsArrowDown, BsArrowLeft, BsBell, BsBellSlash, BsChatDots, BsCheck2All, BsPencilSquare, BsSearch, BsTrash } from "react-icons/bs";
import { useAuthStore } from "@/features/account/store/authStore";
import { useChat } from "../hooks/useChat";
import { rememberMessageDeletionPreview } from "../hooks/useMessageDeletionPreviews";
import { useVisibleReadReceipts } from "../hooks/useVisibleReadReceipts";
import { DELETED_MESSAGE_TEXT } from "../types/chat";
import ChatAvatar from "./ChatAvatar";
import ChatActionDialog, { type ChatDialog } from "./ChatActionDialog";
import ChatListFilter from "./ChatListFilter";
import ChatOptions from "./ChatOptions";
import ChatInboxCounts from "./ChatInboxCounts";
import ChatPrivacySettings from "./ChatPrivacySettings";
import MessageInput from "./MessageInput";
import MessagingSettingsLinks from "./MessagingSettingsLinks";
import styles from "./ChatWindow.module.css";

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const DELETE_FOR_EVERYONE_WINDOW_MS = 60 * 60 * 60 * 1000;

export default function ChatWindow() {
  const userId = useAuthStore((state) => state.user?.id);
  const hydrated = useAuthStore((state) => state.isHydrated);
  const params = useSearchParams();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [lastAtBottom, setLastAtBottom] = useState<{ personId: string | null; position: number }>();
  const [openingUnread, setOpeningUnread] = useState<{ personId: string | null; position: number }>();
  const [dialog, setDialog] = useState<{ personId: string; action: ChatDialog }>();
  const [notice, setNotice] = useState("");
  const requestedPerson = params.get("person");
  const personId = requestedPerson && requestedPerson.length <= 450 ? requestedPerson : null;
  const composing = !personId && params.get("compose") === "1";
  const searchInput = useRef<HTMLInputElement>(null);
  const initializedFor = useRef<string | null>(null);
  const messageList = useRef<HTMLDivElement>(null);
  const previousHistory = useRef<{ personId: string | null; list: HTMLDivElement; lastPosition: number } | null>(null);
  const atBottom = useRef(true);
  const { chats, chatList, conversation, people, send, markRead, mute, messageAction, status,
    filter: chatFilter, setFilter: setChatFilter, hasWaiting } = useChat(personId, debouncedSearch, composing);

  function handleDeleteScheduled(id: string) {
    if (new URLSearchParams(window.location.search).get("person") === id) showChatView();
  }
  const latestPerson = chatList[0]?.person.id;
  const browsingAll = !composing && !search.trim() && !debouncedSearch && chatFilter === "all";
  const emptyInbox = browsingAll && chats.isSuccess && !latestPerson && !personId;

  useEffect(() => {
    if (!hydrated || !userId || initializedFor.current === userId) return;
    // Respect direct links, composing, and returning to the list on mobile.
    if (personId || !browsingAll) {
      initializedFor.current = userId;
      return;
    }
    if (!chats.data || chats.isFetching) return;
    initializedFor.current = userId;
    if (latestPerson) {
      const url = new URL(window.location.href);
      url.searchParams.set("person", latestPerson);
      window.history.replaceState(null, "", url);
    }
  }, [hydrated, userId, personId, browsingAll, chats.data, chats.isFetching, latestPerson]);

  const unavailable = isAxiosError(conversation.error) && conversation.error.response?.status === 404;
  const messages = unavailable ? undefined : conversation.data?.messages;
  const person = unavailable ? undefined : conversation.data?.person;
  const isMuted = conversation.data?.isMuted === true;
  const muteInCurrentChat = mute.variables?.recipientId === personId;
  const historyLoaded = messages !== undefined;
  const unreadMessages = messages?.filter((message) => message.senderId !== userId && !message.isRead);
  const firstUnreadPosition = unreadMessages?.[0]?.position;
  const usedCharacters = messages?.reduce((total, message) => total + message.text.length, 0) ?? 0;
  const firstMessage = messages?.find((message) => !message.isDeleted);
  const waitingCount = conversation.data?.waitingCount ?? 0;
  const openedUnread = openingUnread?.personId === personId ? openingUnread : undefined;
  const dividerPosition = openedUnread?.position ?? firstUnreadPosition;
  const lastPosition = messages?.at(-1)?.position ?? 0;
  const hasNewMessages = lastAtBottom?.personId === personId && messages?.some((message) =>
    !message.isDeleted && message.senderId !== userId && message.position > lastAtBottom.position);
  const reportRead = useCallback((positions: number[]) => {
    if (personId) markRead({ recipientId: personId, positions });
  }, [markRead, personId]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const list = messageList.current;
    if (!list || !historyLoaded) {
      previousHistory.current = null;
      return;
    }
    const openedHistory = previousHistory.current?.list !== list || previousHistory.current?.personId !== personId;
    const historyChanged = previousHistory.current?.lastPosition !== lastPosition;
    previousHistory.current = { personId, list, lastPosition };
    if (openedHistory && firstUnreadPosition !== undefined) {
      const firstUnread = list.querySelector(`[data-message-position="${firstUnreadPosition}"]`);
      // Scroll the history itself so opening a chat does not move the rest of the page.
      if (firstUnread) list.scrollTop += firstUnread.getBoundingClientRect().top - list.getBoundingClientRect().top - 36;
      atBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight <= 24;
      const frame = requestAnimationFrame(() => {
        setOpeningUnread({ personId, position: firstUnreadPosition });
        setLastAtBottom({ personId, position: lastPosition });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (openedHistory || (atBottom.current && historyChanged)) {
      list.scrollTop = list.scrollHeight;
      atBottom.current = true;
      const frame = requestAnimationFrame(() => {
        if (openedHistory) setOpeningUnread(undefined);
        setLastAtBottom({ personId, position: lastPosition });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [personId, lastPosition, historyLoaded, firstUnreadPosition]);

  useVisibleReadReceipts(messageList, messages, userId, personId, reportRead);

  if (!hydrated || !userId) {
    return (
      <div className={`container ${styles.page}`}>
        {hydrated ? <p><Link href="/sign-in">Sign in</Link> to use messaging.</p> : <p role="status">Loading messaging…</p>}
      </div>
    );
  }

  const filterText = search.trim().toLocaleLowerCase();

  function showChatView(next: { person?: string; compose?: boolean } = {}) {
    const query = new URLSearchParams(params);
    query.delete("person");
    query.delete("compose");
    if (next.person) query.set("person", next.person);
    if (next.compose) query.set("compose", "1");
    const url = query.size ? `/messages?${query}` : "/messages";
    window.history.replaceState(null, "", url);
    setSearch("");
    setNotice("");
  }

  const searchPending = search.trim() !== debouncedSearch || people.isFetching;

  function toggleCompose() {
    showChatView({ compose: !composing });
    searchInput.current?.focus();
  }

  return (
    <div className={`container ${styles.page}`}>
      {notice && <p className="alert alert-success py-2" role="status">{notice}</p>}
      <div className="mb-2">
        <button type="button" className="btn btn-link p-0" aria-expanded={privacyOpen}
          aria-controls="chat-privacy-panel" onClick={() => setPrivacyOpen(!privacyOpen)}>
          Messaging privacy
        </button>
      </div>
      <div id="chat-privacy-panel" hidden={!privacyOpen}>
        {privacyOpen && <ChatPrivacySettings showBlockedUsers={false} />}
      </div>
      {status !== "connected" && (
        <p className="small text-body-secondary mb-2" role="status">
          {status === "connecting" ? "Connecting to live updates…" :
            status === "reconnecting" ? "Reconnecting to live updates…" : "Live updates disconnected. Checking for messages periodically."}
        </p>
      )}
      <div className={`row gx-0 ${styles.layout}`}>
        <aside aria-label="Chat list"
          className={`col-lg-4 col-xl-3 card ${styles.sidebar} ${personId ? "d-none d-lg-flex" : ""}`}>
          <div className="d-flex align-items-center justify-content-between border-bottom px-3 px-lg-4 py-3">
            <h1 className="h5 mb-0">
              {composing ? "New chat" : "Active chats"}
            </h1>
            <button type="button" className="btn btn-primary-soft icon-md rounded-circle p-0"
              aria-label={composing ? "Back to active chats" : "New chat"}
              onClick={toggleCompose}>
              {composing ? <BsArrowLeft /> : <BsPencilSquare />}
            </button>
          </div>
          <div className="p-3 p-lg-4 overflow-auto">
            <div className="position-relative mb-3">
              <label className="visually-hidden" htmlFor="chat-search">{composing ? "Search people" : "Search chats"}</label>
              <input id="chat-search" ref={searchInput} type="search" className="form-control pe-5"
                placeholder={composing ? "Search by name or username" : "Search for chats"}
                maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} />
              <BsSearch className="position-absolute top-50 end-0 translate-middle-y me-3 pe-none" aria-hidden="true" />
            </div>
            {!composing && <ChatListFilter filter={chatFilter} onChange={setChatFilter} hasWaiting={hasWaiting} />}
            {!composing && <MessagingSettingsLinks />}
            {composing ? (
              !filterText ? <p className="small text-body-secondary">Enter a name or username.</p>
                : searchPending ? <p role="status">Searching…</p>
                  : people.isError ? <button className="btn btn-link px-0" onClick={() => void people.refetch()}>Retry search</button>
                    : people.data?.length ? people.data.map((entry) => (
                      <button type="button" key={entry.id} onClick={() => showChatView({ person: entry.id })}
                        className={`btn ${styles.chatRow} w-100 text-start d-flex align-items-center gap-2 p-2 mb-1`}>
                        <ChatAvatar person={entry} size={40} />
                        <span className="text-truncate fw-semibold">{entry.name}</span>
                      </button>
                    )) : <p className="small text-body-secondary">No matching people.</p>
            ) : chats.isPending || search.trim() !== debouncedSearch ? <p role="status">Loading chats…</p>
              : chats.isError && !chats.data ? <button className="btn btn-link px-0" onClick={() => void chats.refetch()}>Retry loading chats</button>
                : chatList.length ? chatList.map((chat) => (
                  <div key={chat.person.id} className="d-flex align-items-center gap-2 mb-2">
                  <button type="button" onClick={() => showChatView({ person: chat.person.id })}
                    aria-current={chat.person.id === personId ? "true" : undefined}
                    className={`btn ${styles.chatRow} ${chat.unreadCount > 0 ? styles.unreadRow : ""} flex-grow-1 overflow-hidden text-start d-flex align-items-center gap-2 p-2`}>
                    <ChatAvatar person={chat.person} />
                    <span className={styles.preview}>
                      <span className={`d-block text-truncate ${chat.unreadCount > 0 ? styles.unreadText : "fw-semibold"}`}>
                        {chat.person.name}{chat.isMuted && <BsBellSlash className="ms-1" role="img" aria-label="Muted" />}
                      </span>
                      {(chat.latest.text || chat.latest.isDeleted) && (
                        <span className={`d-block text-truncate small ${chat.unreadCount > 0 ? styles.unreadText : ""}`}>
                          {chat.latest.isDeleted ? DELETED_MESSAGE_TEXT
                            : <>{chat.latest.senderId === userId && "You: "}{chat.latest.text}</>}
                        </span>
                      )}
                      <ChatInboxCounts unreadCount={chat.unreadCount} waitingCount={chat.waitingCount} />
                    </span>
                  </button>
                  <ChatOptions personId={chat.person.id} name={chat.person.name}
                    onDeleteScheduled={() => handleDeleteScheduled(chat.person.id)} />
                  </div>
                )) : <p className="small text-body-secondary">{chatFilter === "waiting" ? "No chats with waiting messages match this view." : chatFilter === "unread" ? "No unread chats match this view." : filterText ? "No matching chats." : "Start a new chat to send a message."}</p>}
            {emptyInbox && (
              <button type="button" className="btn btn-primary d-lg-none" onClick={toggleCompose}>
                Start a chat
              </button>
            )}
            {!composing && chats.hasNextPage && (
              <button type="button" className="btn btn-link px-0" disabled={chats.isFetchingNextPage}
                onClick={() => void chats.fetchNextPage()}>
                {chats.isFetchingNextPage ? "Loading more chats…" : "Load more chats"}
              </button>
            )}
          </div>
        </aside>
        <section aria-label="Conversation"
          className={`col-lg-8 col-xl-9 card ${styles.conversation} ${personId ? "" : "d-none d-lg-flex"}`}>
          {person && messages ? (
            <>
              <div className="d-flex align-items-center gap-2 border-bottom p-3 p-lg-4">
                <button type="button" className="btn btn-light d-lg-none"
                  aria-label="Back to chats" onClick={() => showChatView()}><BsArrowLeft /></button>
                <ChatAvatar person={person} />
                <div className={styles.preview}>
                  <h2 className="h6 mb-0 text-truncate">{person.name}</h2>
                </div>
                <button type="button" className="btn btn-outline-secondary btn-sm ms-auto"
                  disabled={muteInCurrentChat && mute.isPending}
                  onClick={() => mute.mutate({ recipientId: person.id, muted: !isMuted })}>
                  {isMuted ? <BsBellSlash className="me-1" aria-hidden="true" /> : <BsBell className="me-1" aria-hidden="true" />}
                  {isMuted ? "Unmute chat" : "Mute chat"}
                </button>
                <ChatOptions personId={person.id} name={person.name} onDeleteScheduled={() => handleDeleteScheduled(person.id)}>
                    <Dropdown.Item as="button" disabled={!messages.some((message) => !message.isDeleted && message.senderId !== userId)}
                      onClick={() => setDialog({ personId: person.id, action: { kind: "report" } })}>
                      Report message
                    </Dropdown.Item>
                    <Dropdown.Item as="button" className="text-danger"
                      onClick={() => setDialog({ personId: person.id, action: { kind: "block" } })}>
                      Block user
                    </Dropdown.Item>
                </ChatOptions>
              </div>
              {muteInCurrentChat && mute.isError && (
                <p className="small text-danger px-3 mt-2 mb-0" role="alert">Could not update chat notifications. Try again.</p>
              )}
              {waitingCount > 0 && (
                <div className="alert alert-warning mx-3 mt-2 mb-0 py-2 small d-flex flex-wrap align-items-center gap-2">
                  <span role="status">{
                    `${waitingCount} new ${waitingCount === 1 ? "message is" : "messages are"} waiting. Delete older messages from your view to make space.`}</span>
                  {firstMessage && (
                    <button type="button" className="btn btn-outline-dark btn-sm ms-auto"
                      onClick={() => setDialog({ personId: person.id, action: { kind: "make-room" } })}>
                      Make room
                    </button>
                  )}
                </div>
              )}
              <div ref={messageList} className={`flex-grow-1 overflow-auto p-3 p-lg-4 ${styles.history}`}
                onScroll={({ currentTarget }) => {
                  atBottom.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight <= 24;
                  if (atBottom.current) setLastAtBottom({ personId, position: lastPosition });
                }}
                role="log" aria-label="Messages" aria-live="polite" tabIndex={-1}>
                {messages.length === 0 && <p className="text-center text-body-secondary mt-3">Start the conversation with a message.</p>}
                {messages.map((message) => {
                  const own = message.senderId === userId;
                  return (
                    <Fragment key={message.position}>
                    {!message.isDeleted && message.position === dividerPosition && (
                      <p className="text-center text-primary small fw-semibold border-top pt-2 mb-2">New messages</p>
                    )}
                    <div data-message-position={message.position}
                      className={`d-flex gap-2 mb-3 ${own ? "justify-content-end" : ""}`}>
                      <button type="button" className="btn btn-sm btn-light align-self-start"
                        aria-label={`Delete message ${message.position}`}
                        onClick={() => setDialog({ personId: person.id, action: {
                          kind: "delete", position: message.position,
                          deleteForEveryoneUntil: own && !message.isDeleted
                            ? Date.parse(message.sentAt) + DELETE_FOR_EVERYONE_WINDOW_MS : undefined,
                        } })}>
                        <BsTrash aria-hidden="true" />
                      </button>
                      {!own && <ChatAvatar person={person} size={36} />}
                      <div className={`d-flex flex-column ${styles.message} ${own ? "align-items-end" : "align-items-start"}`}>
                        <div className={`p-2 px-3 rounded-2 ${styles.bubble} ${message.isDeleted
                          ? "bg-light text-body-secondary fst-italic" : own ? "bg-primary text-white" : "bg-light text-body"}`}>
                          <span className="visually-hidden">{own ? "You: " : `${person.name}: `}</span>
                          {message.isDeleted ? DELETED_MESSAGE_TEXT : message.text}
                        </div>
                        <time dateTime={message.sentAt} className="small text-body-secondary mt-1">
                          {timeFormat.format(new Date(message.sentAt))}
                          {own && !message.isDeleted && (message.isWaiting
                            ? <span className="ms-2">Waiting for space</span>
                            : message.isRead && <BsCheck2All className="text-primary ms-1" role="img" aria-label="Read" />)}
                        </time>
                      </div>
                    </div>
                    </Fragment>
                  );
                })}
              </div>
              {hasNewMessages && (
                <div className="text-center pb-2">
                  <button className="btn btn-primary btn-sm" type="button" onClick={() => {
                    const list = messageList.current;
                    if (!list) return;
                    list.scrollTop = list.scrollHeight;
                    list.focus({ preventScroll: true });
                    atBottom.current = true;
                    setLastAtBottom({ personId, position: lastPosition });
                  }}>
                    <BsArrowDown aria-hidden="true" className="me-1" /> New messages
                  </button>
                </div>
              )}
              <MessageInput key={person.id} draftKey={JSON.stringify([userId, person.id])} usedCharacters={usedCharacters}
                onChooseMessage={firstMessage ? () => {
                  const button = messageList.current?.querySelector<HTMLButtonElement>(
                    `[data-message-position="${firstMessage.position}"] button`);
                  button?.focus();
                } : undefined}
                send={(text, requestId) => send.mutateAsync({ recipientId: person.id, text, requestId })} />
              {dialog?.personId === person.id && (
                <ChatActionDialog action={dialog.action} person={person}
                  messages={messages.filter((message) => !message.isDeleted)}
                  waitingCount={waitingCount}
                  waitingLengths={conversation.data?.waitingLengths ?? []}
                  received={messages.filter((message) => !message.isDeleted && message.senderId !== userId)}
                  onClose={() => setDialog(undefined)}
                  onSubmit={async (action) => {
                    const removed = action.kind === "delete" && !action.forEveryone
                      ? messages.find((entry) => entry.position === action.position) : undefined;
                    const deletion = await messageAction.mutateAsync(action);
                    if (deletion && removed && userId) {
                      const text = removed.isDeleted ? DELETED_MESSAGE_TEXT : removed.text;
                      rememberMessageDeletionPreview(userId, deletion, text);
                    }
                    if (action.kind === "block") showChatView();
                    setNotice(action.kind === "report" ? "Message reported."
                      : action.kind === "block" ? "User blocked."
                        : action.kind === "make-room" ? "Selected messages removed."
                          : action.forEveryone ? "Message deleted for everyone." : "");
                  }} />
              )}
            </>
          ) : emptyInbox || composing ? (
            <div className="m-auto text-center p-4">
              <span className="d-inline-flex rounded-circle bg-primary-subtle text-primary p-3 mb-3">
                <BsChatDots size={36} aria-hidden="true" />
              </span>
              <h2 className="h5">{composing ? "Start a conversation" : "No conversations yet"}</h2>
              <p className="text-body-secondary">
                {composing ? "Search for someone by name or username to send a message." : "Your conversations will appear here once you send or receive a message."}
              </p>
              {!composing && <button type="button" className="btn btn-primary" onClick={toggleCompose}>
                Start a chat
              </button>}
            </div>
          ) : (
            <div className="p-4">
              {personId && <button type="button" className="btn btn-light d-lg-none mb-3"
                onClick={() => showChatView()}><BsArrowLeft /> Back to chats</button>}
              {unavailable ? <p role="alert">This conversation is unavailable.</p> : personId && conversation.isError
                ? <p role="alert">Could not load this chat. <button className="btn btn-link p-0" onClick={() => void conversation.refetch()}>Try again</button></p>
                : <p className="text-body-secondary mb-0" role="status">{personId || chats.isPending ? "Loading conversation…" : "Select a chat or start a new one."}</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
