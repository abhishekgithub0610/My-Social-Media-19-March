"use client";

import { useBlockedUsers } from "../hooks/useBlockedUsers";
import { useAuthRedirect } from "../hooks/useAuthRedirect";

export default function BlockedUsersSettings() {
  useAuthRedirect();
  const { userId, list, change } = useBlockedUsers();

  if (!userId) return null;

  return (
    <section className="card card-body" aria-labelledby="blocked-users-title">
      <h1 className="h5" id="blocked-users-title">Manage blocked users</h1>
      <p className="text-body-secondary">Blocking limits contact and visibility between accounts across the app.</p>
      {list.isPending && <p role="status">Loading blocked users…</p>}
      {list.isError && (
        <p role="alert">Could not load blocked users.{" "}
          <button type="button" className="btn btn-link p-0" onClick={() => void list.refetch()}>Try again</button>
        </p>
      )}
      {list.data?.length === 0 && <p className="mb-0">No blocked users.</p>}
      {!!list.data?.length && (
        <ul className="list-unstyled mb-0">
          {list.data.map((person) => (
            <li key={person.id} className="d-flex justify-content-between align-items-center gap-2 border-top py-2">
              <span>{person.name}</span>
              <button type="button" className="btn btn-outline-secondary btn-sm" disabled={change.isPending}
                aria-label={`Unblock ${person.name}`}
                onClick={() => change.mutate({ personId: person.id, blocked: false })}>
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
      {change.isSuccess && <p role="status" className="text-success mb-0">User unblocked.</p>}
      {change.isError && <p role="alert" className="text-danger mb-0">Could not unblock this user. Try again.</p>}
    </section>
  );
}
