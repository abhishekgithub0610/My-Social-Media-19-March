"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Offcanvas } from "react-bootstrap";
import { BsBellSlash, BsPencilSquare, BsSearch, BsXLg } from "react-icons/bs";
import { useAuthStore } from "@/features/account/store/authStore";
import { useChat } from "../hooks/useChat";
import { DELETED_MESSAGE_TEXT } from "../types/chat";
import ChatAvatar from "./ChatAvatar";
import ChatListFilter from "./ChatListFilter";
import ChatOptions from "./ChatOptions";
import ChatInboxCounts from "./ChatInboxCounts";
import MessagingSettingsLinks from "./MessagingSettingsLinks";
import styles from "./ChatWindow.module.css";

const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

function messageAge(sentAt: string) {
  const minutes = Math.floor(Math.max(0, Date.now() - new Date(sentAt).getTime()) / 60000);
  if (minutes < 60) return relativeTime.format(-minutes, "minute");
  if (minutes < 1440) return relativeTime.format(-Math.floor(minutes / 60), "hour");
  return relativeTime.format(-Math.floor(minutes / 1440), "day");
}

export default function MessagingDrawer({ onClose }: { onClose: () => void }) {
  const userId = useAuthStore((state) => state.user?.id);
  const pathname = usePathname();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const { chats, chatList: conversations, filter: chatFilter, setFilter: setChatFilter, hasWaiting } = useChat(null, filter, false);
  const searching = search.trim() !== filter || chats.isPending;

  useEffect(() => {
    const timer = setTimeout(() => setFilter(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  function navigate(event: { preventDefault(): void }, href: string) {
    if (pathname === "/messages") {
      event.preventDefault();
      window.history.pushState(null, "", href);
    }
    onClose();
  }

  function handleDeleteScheduled(id: string) {
    if (window.location.pathname === "/messages") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("person") === id) {
        params.delete("person");
        const query = params.toString();
        window.history.replaceState(null, "", query ? `/messages?${query}` : "/messages");
      }
    }
    onClose();
  }

  return (
    <>
      <Offcanvas.Header className="d-flex justify-content-between">
        <Offcanvas.Title as="h2" className="h5 mb-0" id="offcanvasChatTitle">Messaging</Offcanvas.Title>
        <div className="d-flex gap-1">
          <Link className="btn btn-secondary-soft-hover py-1 px-2" href="/messages?compose=1"
            aria-label="New chat" onNavigate={(event) => navigate(event, "/messages?compose=1")}><BsPencilSquare aria-hidden="true" /></Link>
          <button className="btn btn-secondary-soft-hover py-1 px-2" type="button"
            aria-label="Close messaging" onClick={onClose}><BsXLg aria-hidden="true" /></button>
        </div>
      </Offcanvas.Header>
      <Offcanvas.Body className="pt-0 custom-scrollbar">
        <div className="rounded position-relative mb-3">
          <input className="form-control ps-5 bg-light" type="search" placeholder="Search..."
            aria-label="Search recent chats" maxLength={100} value={search}
            onChange={(event) => setSearch(event.target.value)} />
          <BsSearch aria-hidden="true" className="position-absolute top-50 start-0 translate-middle-y ms-3 pe-none" />
        </div>
        <ChatListFilter filter={chatFilter} onChange={setChatFilter} hasWaiting={hasWaiting} />
        <MessagingSettingsLinks onNavigate={onClose} />
        {searching && <p className="small text-body-secondary" role="status">Loading chats…</p>}
        {!searching && chats.isError && conversations.length === 0 && (
          <button type="button" className="btn btn-link p-0" onClick={() => void chats.refetch()}>Retry loading chats</button>
        )}
        {!searching && !chats.isError && conversations.length === 0 && (
          <p className="small text-body-secondary">{chatFilter === "waiting" ? "No chats with waiting messages match this view." : chatFilter === "unread" ? "No unread chats match this view." : filter ? "No matching chats." : "Your recent chats will appear here."}</p>
        )}
        {!searching && conversations.length > 0 && (
          <ul className="list-unstyled mb-0">
            {conversations.map(({ person, latest, unreadCount, isMuted, waitingCount }) => {
              const href = `/messages?${new URLSearchParams({ person: person.id })}`;
              return (
                <li key={person.id} className="d-flex align-items-center gap-2 mb-3">
                  <Link href={href} onNavigate={(event) => navigate(event, href)}
                    className={`hstack flex-grow-1 overflow-hidden gap-3 rounded-2 p-2 ${unreadCount > 0 ? styles.unreadRow : "text-reset"}`}>
                    <ChatAvatar person={person} />
                    <span className="flex-grow-1 overflow-hidden">
                      <span className={`d-block text-truncate ${unreadCount > 0 ? styles.unreadText : "fw-semibold"}`}>
                        {person.name}{isMuted && <BsBellSlash className="ms-1" role="img" aria-label="Muted" />}
                      </span>
                      {(latest.text || latest.isDeleted) && (
                        <span className={`d-block small text-truncate ${unreadCount > 0 ? styles.unreadText : "text-body-secondary"}`}>
                          {latest.isDeleted ? DELETED_MESSAGE_TEXT : <>{latest.senderId === userId && "You: "}{latest.text}</>}
                        </span>
                      )}
                      <ChatInboxCounts unreadCount={unreadCount} waitingCount={waitingCount} />
                    </span>
                    <span className="d-flex flex-column align-items-end gap-1 flex-shrink-0">
                      <time dateTime={latest.sentAt} className="small text-body-secondary text-nowrap">
                        {messageAge(latest.sentAt)}
                      </time>
                    </span>
                  </Link>
                  <ChatOptions personId={person.id} name={person.name}
                    onDeleteScheduled={() => handleDeleteScheduled(person.id)} />
                </li>
              );
            })}
          </ul>
        )}
        {!searching && chats.hasNextPage && (
          <button type="button" className="btn btn-link p-0 mb-3" disabled={chats.isFetchingNextPage}
            onClick={() => void chats.fetchNextPage()}>
            {chats.isFetchingNextPage ? "Loading more chats…" : "Load more chats"}
          </button>
        )}
        <Link className="btn btn-primary-soft w-100" href="/messages"
          onNavigate={(event) => navigate(event, "/messages")}>See all in messaging</Link>
      </Offcanvas.Body>
    </>
  );
}
