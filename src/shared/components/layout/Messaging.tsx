"use client";

import { useId, useState } from "react";
import { Offcanvas } from "react-bootstrap";
import { BsChatLeftTextFill } from "react-icons/bs";
import MessagingDrawer from "@/features/chat/components/MessagingDrawer";
import { useUnreadChatCount } from "@/features/chat/hooks/useChat";

export default function Messaging() {
  const [open, setOpen] = useState(false);
  const unread = useUnreadChatCount();
  const unreadDescription = useId();
  const close = () => setOpen(false);

  return (
    <>
      <button type="button" className="nav-link bg-light icon-md btn btn-light p-0 position-relative"
        aria-label="Messaging" aria-haspopup="dialog" aria-controls="offcanvasChat"
        aria-describedby={unread > 0 ? unreadDescription : undefined}
        aria-expanded={open} onClick={() => setOpen(true)}>
        <BsChatLeftTextFill size={15} aria-hidden="true" />
        {unread > 0 && (
          <span className="badge rounded-pill bg-primary position-absolute top-0 start-100 translate-middle">
            <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
            <span className="visually-hidden" id={unreadDescription}>{unread} unread {unread === 1 ? "conversation" : "conversations"}</span>
          </span>
        )}
      </button>
      <Offcanvas show={open} onHide={close} placement="end"
        id="offcanvasChat" aria-labelledby="offcanvasChatTitle">
        {open && <MessagingDrawer onClose={close} />}
      </Offcanvas>
    </>
  );
}
