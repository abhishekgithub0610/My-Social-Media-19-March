"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/features/account/store/authStore";
import { useSearch } from "./useSearch";
import { hitPath, searchPath, searchRanges, searchRangeFromParam, searchTabs, supportsContentOptions, type SearchRange, type SearchSort, type SearchHit, type SearchTab } from "./searchApi";
import { SearchHighlight } from "./SearchHighlight";
import { SearchHitLabel } from "./SearchHitLabel";

function ResultList({ hits, query }: { hits: SearchHit[]; query: string }) {
  return (
    <ul className="list-group mb-2">
      {hits.map((hit) => (
        <li className="list-group-item position-relative" key={`${hit.kind}-${hit.id}`}>
          <small className="text-capitalize text-body-secondary">
            {hit.kind} {hit.publishedAt && `· ${new Date(hit.publishedAt).toLocaleDateString()}`}
          </small>
          <Link href={hitPath(hit)} className="stretched-link"><SearchHitLabel hit={hit} query={query} /></Link>
          {hit.excerpt && <p className="mb-0 mt-2 text-break"><SearchHighlight text={hit.excerpt} query={query} /></p>}
        </li>
      ))}
    </ul>
  );
}

const previewGroups = [
  { heading: "People and Pages", categories: ["people", "pages"] },
  { heading: "Posts", categories: ["posts"] },
  { heading: "Blogs", categories: ["blogs"] },
] as const;

function ResultPreviews({ hits, query }: { hits: SearchHit[]; query: string }) {
  return previewGroups.map(({ heading, categories }) => {
    const group = hits.filter(({ kind }) => categories.some((category) => category === kind));
    if (!group.length) return null;

    return (
      <section key={heading} className="mb-4">
        <h2 className="h5">{heading}</h2>
        <ResultList hits={group} query={query} />
        <div className="d-flex flex-wrap gap-3">
          {categories.filter((category) => group.some(({ kind }) => category === kind)).map((category) => (
            <Link key={category} href={searchPath(query, category)}>View all {category}</Link>
          ))}
        </div>
      </section>
    );
  });
}

export default function SearchResults({ query, tab, page, sort, range }: { query: string; tab: SearchTab; page: number; sort: SearchSort; range: SearchRange }) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const { data, isError, isPending, refetch } = useSearch(query, tab, { page, sort, range });

  return (
    <div className="container py-4">
      <h1 className="h4">{query ? `Results for “${query}”` : "Search"}</h1>
      <nav className="nav nav-tabs mb-3" aria-label="Search categories">
        {searchTabs.map((item) => (
          <Link key={item} href={searchPath(query, item, 1, sort, range)}
            className={`nav-link text-capitalize ${tab === item ? "active" : ""}`}
            aria-current={tab === item ? "page" : undefined}>
            {item}
          </Link>
        ))}
      </nav>
      {supportsContentOptions(tab) && user && query.length >= 2 && (
        <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
          <nav className="nav nav-pills gap-1" aria-label="Sort search results">
            {(["relevance", "newest"] as const).map((option) => (
              <Link key={option} href={searchPath(query, tab, 1, option, range)}
                aria-current={sort === option ? "page" : undefined}
                className={`nav-link text-capitalize px-3 py-1 ${sort === option ? "active" : ""}`}>
                {option}
              </Link>
            ))}
          </nav>
          <label className="d-flex align-items-center gap-2 small">
            Date range
            <select className="form-select form-select-sm w-auto" value={range}
              onChange={(event) => router.push(searchPath(query, tab, 1, sort, searchRangeFromParam(tab, event.target.value)))}>
              {Object.entries(searchRanges).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      )}
      {!user ? <p><Link href="/sign-in">Sign in</Link> to search.</p>
        : query.length < 2 ? <p>Enter at least two characters to search.</p>
        : isError ? <p role="alert">Search is unavailable. <button onClick={() => refetch()} className="btn btn-link p-0">Retry</button></p>
        : isPending ? <p role="status">Searching…</p>
        : !data?.items.length ? (<div>
            <p role="status">{range === "any" ? "No results found." : "No results in this date range."}</p>
            {range !== "any" && <Link href={searchPath(query, tab, 1, sort)}>Clear date filter</Link>}
            {data?.suggestedQuery && (
              <p>Did you mean <Link href={searchPath(data.suggestedQuery, tab)}>{data.suggestedQuery}</Link>?</p>
            )}
          </div>) : tab === "all" ? <ResultPreviews hits={data.items} query={query} />
        : <ResultList hits={data.items} query={query} />}
      <nav className="d-flex gap-3" aria-label="Search pages">
        {page > 1 && <Link href={searchPath(query, tab, page - 1, sort, range)}>Previous</Link>}
        {data?.hasMore && <Link href={searchPath(query, tab, page + 1, sort, range)}>Next</Link>}
      </nav>
    </div>
  );
}
