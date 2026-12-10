import { useEffect } from "react";
import type { RefObject } from "react";
import type { ChatMessage } from "../types/chat";

export function useVisibleReadReceipts(
  list: RefObject<HTMLDivElement | null>,
  messages: ChatMessage[] | undefined,
  userId: string | undefined,
  recipientId: string | null,
  report: (positions: number[]) => void,
) {
  useEffect(() => {
    const container = list.current;
    if (!container || !messages || !userId || !recipientId) return;
    const unread = new Set(messages.filter((message) =>
      message.senderId !== userId && !message.isRead).map((message) => message.position));
    if (!unread.size) return;

    const elements = Array.from(container.querySelectorAll<HTMLElement>("[data-message-position]"))
      .filter((element) => unread.has(Number(element.dataset.messagePosition)));
    let active = true;
    const observer = new IntersectionObserver((entries) => {
      if (!active || document.visibilityState !== "visible") return;
      const positions = entries
        .filter((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.01)
        .map(({ target }) => {
          observer.unobserve(target);
          return Number((target as HTMLElement).dataset.messagePosition);
        });
      if (positions.length) report(positions);
    }, { threshold: 0.01 });

    function observeWhenVisible() {
      observer.disconnect();
      if (document.visibilityState === "visible") {
        elements.forEach((element) => observer.observe(element));
      }
    }

    observeWhenVisible();
    document.addEventListener("visibilitychange", observeWhenVisible);
    return () => {
      active = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", observeWhenVisible);
    };
  }, [list, messages, userId, recipientId, report]);
}
