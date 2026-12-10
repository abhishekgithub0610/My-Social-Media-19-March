export default function ChatInboxCounts({ unreadCount, waitingCount = 0 }: {
  unreadCount: number;
  waitingCount?: number;
}) {
  if (!unreadCount && !waitingCount) return null;

  return (
    <span className="d-flex flex-wrap align-items-center gap-1 small mt-1">
      {unreadCount > 0 && (
        <span className="badge rounded-pill bg-primary" aria-label={`${unreadCount} unread messages`}>
          {unreadCount} unread
        </span>
      )}
      {waitingCount > 0 && (
        <span className="badge rounded-pill text-bg-warning" aria-label={`${waitingCount} waiting messages`}>
          {waitingCount} waiting
        </span>
      )}
    </span>
  );
}
