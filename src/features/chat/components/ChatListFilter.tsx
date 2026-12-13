import type { ChatFilter } from "../types/chat";

const options = { all: "All", unread: "Unread", waiting: "Waiting" } as const;

export default function ChatListFilter({ filter, onChange, hasWaiting }: {
  filter: ChatFilter;
  onChange: (value: ChatFilter) => void;
  hasWaiting: boolean;
}) {
  return (
    <div className="d-flex gap-2 mb-3" role="group" aria-label="Filter chats">
      {(Object.keys(options) as ChatFilter[]).filter((option) => option !== "waiting" || hasWaiting).map((option) => (
        <button key={option} type="button" className={`btn btn-sm ${filter === option ? "btn-primary" : "btn-outline-secondary"}`}
          aria-pressed={filter === option} onClick={() => onChange(option)}>{options[option]}</button>
      ))}
    </div>
  );
}
