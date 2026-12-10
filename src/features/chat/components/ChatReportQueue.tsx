"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useState } from "react";
import { useAuthStore } from "@/features/account/store/authStore";
import { chatReportReasons } from "../chatReportReasons";
import { useChatReports } from "../hooks/useChatReports";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
// SQL Server returns the UTC report timestamp without an offset.
const reportTime = (value: string) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`;

function ReportList({ adminId, resolved }: { adminId: string; resolved: boolean }) {
  const { reports, resolve } = useChatReports(adminId, resolved);
  if (reports.isPending) return <p role="status">Loading message reports…</p>;
  if (reports.isError && !reports.data) {
    if (isAxiosError(reports.error) && [401, 403].includes(reports.error.response?.status ?? 0)) {
      return <p role="alert">You don’t have access to message reports.</p>;
    }
    return <p role="alert">Could not load reports.{" "}
      <button type="button" className="btn btn-link p-0" onClick={() => void reports.refetch()}>Try again</button>
    </p>;
  }

  const items = Array.from(new Map(
    reports.data?.pages.flatMap((page) => page.map((report) => [report.id, report] as const)),
  ).values());
  return (
    <>
      {!resolved && resolve.isSuccess && <p role="status" className="alert alert-success">Report resolved.</p>}
      {!resolved && resolve.isError && <p role="alert" className="alert alert-danger">Could not resolve the report. Try again.</p>}
      {!items.length && <p className="text-body-secondary">{resolved ? "No resolved message reports." : "No pending message reports."}</p>}
      <ul className="list-unstyled">
        {items.map((report) => (
          <li key={report.id} className="card card-body mb-3">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
              <h2 className="h6 mb-0">{chatReportReasons.find(([value]) => value === report.reason)?.[1] ?? "Other"}</h2>
              <time className="small text-body-secondary" dateTime={reportTime(report.reportedAt)}>
                Reported {dateTime.format(new Date(reportTime(report.reportedAt)))}
              </time>
            </div>
            <blockquote className="border-start border-3 ps-3 my-3 text-break" style={{ whiteSpace: "pre-wrap" }}>
              {report.text}
            </blockquote>
            {report.description && <p className="text-break mb-2" style={{ whiteSpace: "pre-wrap" }}>{report.description}</p>}
            <dl className="small mb-3 text-break">
              <dt>Sender</dt><dd>{report.senderId}</dd>
              <dt>Reported by</dt><dd>{report.reporterId}</dd>
              <dt>Sent</dt><dd><time dateTime={report.sentAt}>{dateTime.format(new Date(report.sentAt))}</time></dd>
            </dl>
            {resolved ? (
              <dl className="small mb-0 text-break">
                <dt>Resolved by</dt><dd>{report.resolvedByName || report.resolvedById || "Unavailable"}</dd>
                <dt>Resolved at</dt><dd>{report.resolvedAt
                  ? <time dateTime={report.resolvedAt}>{dateTime.format(new Date(report.resolvedAt))}</time>
                  : "Unavailable"}</dd>
                {report.resolutionNote && <>
                  <dt>Resolution note</dt><dd style={{ whiteSpace: "pre-wrap" }}>{report.resolutionNote}</dd>
                </>}
              </dl>
            ) : (
              <form onSubmit={(event) => {
                event.preventDefault();
                const note = new FormData(event.currentTarget).get("note");
                resolve.mutate({ id: report.id, note: typeof note === "string" ? note : "" });
              }}>
                <label className="form-label small" htmlFor={`resolution-${report.id}`}>Resolution note (optional)</label>
                <textarea className="form-control mb-2" id={`resolution-${report.id}`} name="note"
                  rows={2} maxLength={500} disabled={resolve.isPending} />
                <button type="submit" className="btn btn-outline-primary btn-sm" disabled={resolve.isPending}>
                  {resolve.isPending && resolve.variables?.id === report.id ? "Resolving…" : "Mark resolved"}
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {reports.hasNextPage && <button type="button" className="btn btn-outline-secondary"
        disabled={reports.isFetchingNextPage} onClick={() => void reports.fetchNextPage()}>
        {reports.isFetchingNextPage ? "Loading…" : "Load more reports"}
      </button>}
    </>
  );
}

export default function ChatReportQueue() {
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.isHydrated);
  const [resolved, setResolved] = useState(false);

  return (
    <div className="container pt-5 pb-4 mt-4">
      <Link href="/messages" className="small">Back to messaging</Link>
      <h1 className="h4 mt-3 mb-4">Message reports</h1>
      {!hydrated ? <p role="status">Loading…</p>
        : !user ? <p><Link href="/sign-in">Sign in</Link> to continue.</p>
          : user.role !== "Admin" ? <p role="alert">You don’t have access to message reports.</p>
            : <>
              <div className="btn-group mb-4" role="group" aria-label="Report status">
                <button type="button" className={`btn btn-sm ${resolved ? "btn-outline-primary" : "btn-primary"}`}
                  aria-pressed={!resolved} onClick={() => setResolved(false)}>Pending</button>
                <button type="button" className={`btn btn-sm ${resolved ? "btn-primary" : "btn-outline-primary"}`}
                  aria-pressed={resolved} onClick={() => setResolved(true)}>Resolved</button>
              </div>
              <ReportList adminId={user.id} resolved={resolved} />
            </>}
    </div>
  );
}
