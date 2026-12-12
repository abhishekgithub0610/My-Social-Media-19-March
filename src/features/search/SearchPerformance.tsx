"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useAuthStore } from "@/features/account/store/authStore";
import { getSearchPerformance, searchHistoryPeriods, type SearchHistoryPeriod } from "./searchPerformanceApi";

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const percentFormat = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const ms = (value: number | null) => value === null ? "—" : `${numberFormat.format(value)} ms`;
const percent = (value: number | null) => value === null ? "—" : percentFormat.format(value);

export default function SearchPerformance() {
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.isHydrated);
  const [hours, setHours] = useState<SearchHistoryPeriod>(24);
  const report = useQuery({
    queryKey: ["search-performance", user?.id, hours],
    queryFn: ({ signal }) => getSearchPerformance(hours, signal),
    enabled: hydrated && user?.role === "Admin",
    staleTime: 30_000,
    retry: false,
  });

  return (
    <section className="card" aria-labelledby="search-performance-title">
      <div className="card-body">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <h2 id="search-performance-title" className="h4 mb-0">Search performance</h2>
          {hydrated && user?.role === "Admin" && (
            <div className="d-flex gap-2">
              <select aria-label="Report period" className="form-select form-select-sm w-auto" value={hours}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (value === 24 || value === 168 || value === 720) setHours(value);
                }}>
                {Object.entries(searchHistoryPeriods).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <button type="button" className="btn btn-sm btn-outline-primary"
              disabled={report.isFetching} onClick={() => report.refetch()}>
              {report.isFetching ? "Refreshing…" : "Refresh"}
              </button>
            </div>
          )}
        </div>
        {!hydrated ? <p role="status">Loading…</p>
          : !user ? <p><Link href="/sign-in">Sign in</Link> to continue.</p>
          : user.role !== "Admin" ? <p role="alert">You don’t have access to search performance.</p>
          : report.isError ? <p role="alert">Could not load search performance.</p>
          : !report.data ? <p role="status">Loading search performance…</p>
          : (
            <>
              <p className="small text-body-secondary">
                {dateFormat.format(new Date(Math.max(Date.parse(report.data.windowStart), Date.parse(report.data.collectionStartedAt))))}
                {" – "}{dateFormat.format(new Date(report.data.generatedAt))}.
                Totals combine hourly samples from API instances sharing this database. New samples can take up to 15 seconds to appear.
              </p>
              <div className="table-responsive">
                <table className="table align-middle">
                  <caption>Latency percentiles are approximate. Zero-result rate uses successful requests.</caption>
                  <thead><tr>
                    <th scope="col">Tab</th>
                    <th scope="col" className="text-end">Requests</th>
                    <th scope="col" className="text-end">Successful</th>
                    <th scope="col" className="text-end">Zero results</th>
                    <th scope="col" className="text-end">p50</th>
                    <th scope="col" className="text-end">p95</th>
                  </tr></thead>
                  <tbody>
                    {report.data.tabs.map((tab) => (
                      <tr key={tab.scope}>
                        <th scope="row" className="text-capitalize">{tab.scope}</th>
                        <td className="text-end">{numberFormat.format(tab.requests)}</td>
                        <td className="text-end">{numberFormat.format(tab.successfulRequests)}</td>
                        <td className="text-end text-nowrap">
                          {percent(tab.zeroResultRate)}{tab.successfulRequests > 0 && ` (${numberFormat.format(tab.zeroResults)})`}
                        </td>
                        <td className="text-end text-nowrap">{ms(tab.p50Ms)}</td>
                        <td className="text-end text-nowrap">{ms(tab.p95Ms)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3 className="h5 mt-3">Slow Blog searches</h3>
              <p className="small text-body-secondary">
                Successful Blog requests taking at least {ms(report.data.slowBlogThresholdMs)}.
                SQL time measures command execution through the start of row reading.
              </p>
              {report.data.slowBlogs.samples === 0 ? <p className="mb-0">No slow Blog samples in this window.</p> : (
                <dl className="row mb-0">
                  <dt className="col-sm-7">Samples</dt>
                  <dd className="col-sm-5">{numberFormat.format(report.data.slowBlogs.samples)}</dd>
                  <dt className="col-sm-7">Average API time</dt>
                  <dd className="col-sm-5">{ms(report.data.slowBlogs.averageRequestMs)}</dd>
                  <dt className="col-sm-7">Average Blog SQL time</dt>
                  <dd className="col-sm-5">{ms(report.data.slowBlogs.averageBlogSqlMs)}</dd>
                  <dt className="col-sm-7">Blog SQL share of total API time</dt>
                  <dd className="col-sm-5">{percent(report.data.slowBlogs.blogSqlShare)}</dd>
                  <dt className="col-sm-7">Samples with at least half their time in Blog SQL</dt>
                  <dd className="col-sm-5">{numberFormat.format(report.data.slowBlogs.sqlMajoritySamples)}</dd>
                </dl>
              )}
            </>
          )}
      </div>
    </section>
  );
}
