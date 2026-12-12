"use client";

import { Suspense, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BsArrowRight, BsClockHistory, BsSearch, BsX } from "react-icons/bs";
import { useAuthStore } from "@/features/account/store/authStore";
import { hitPath, searchPath, searchRangeFromParam, searchSortFromParam, searchTabFromParam } from "./searchApi";
import { SearchHitLabel } from "./SearchHitLabel";
import { useSearch } from "./useSearch";
import styles from "./search.module.css";

const noRecents: string[] = [];

export default function NavbarSearch({ mobileOpen }: { mobileOpen: boolean }) {
  return <Suspense fallback={null}><NavbarSearchField mobileOpen={mobileOpen} /></Suspense>;
}

function NavbarSearchField({ mobileOpen }: { mobileOpen: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const searchRoute = pathname === "/search";
  const urlQuery = searchRoute ? (params.get("q") ?? "").trim().slice(0, 100) : "";
  const tab = searchRoute ? searchTabFromParam(params.get("tab")) : "all";
  const sort = searchSortFromParam(tab, params.get("sort"));
  const range = searchRangeFromParam(tab, params.get("range"));
  const location = searchRoute ? pathname + "?" + params.toString() : pathname;
  const listId = useId();
  const root = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const userId = useAuthStore((state) => state.user?.id);
  const recentKey = `navbar-search:${userId ?? ""}`;
  const [history, setHistory] = useState<{ key: string; items: string[] }>();
  const [text, setText] = useState(urlQuery);
  const [previousLocation, setPreviousLocation] = useState(location);
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [activeChoice, setActiveChoice] = useState<string>();
  if (previousLocation !== location) {
    setPreviousLocation(location);
    if (searchRoute) setText(urlQuery);
    setOpen(false);
    setActiveChoice(undefined);
  }

  const query = text.trim();
  const current = debounced === query;
  const result = useSearch(debounced, "suggestions", { enabled: open && current });
  const hits = current ? result.data?.items ?? [] : [];
  const recent = history?.key === recentKey ? history.items : noRecents;
  const choices = query.length >= 2 ? [...hits.map((hit) => `${hit.kind}-${hit.id}`), "all"] : query ? [] : recent;
  const active = activeChoice === undefined ? -1 : choices.indexOf(activeChoice);
  const expanded = open && (query.length >= 2 || choices.length > 0);

  function updateRecent(items: string[]) {
    setHistory({ key: recentKey, items });
    try { localStorage.setItem(recentKey, JSON.stringify(items)); } catch {}
  }

  function focusSearch() {
    if (history?.key !== recentKey) {
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
        if (Array.isArray(saved)) {
          setHistory({ key: recentKey, items: saved.filter((item): item is string => typeof item === "string").slice(0, 5) });
        }
      } catch {}
    }
    setOpen(true);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  function navigate(index = -1) {
    const recentTerm = !query && index >= 0 ? recent[index] : undefined;
    const term = recentTerm ?? query;
    if (term.length < 2) return;
    const href = !recentTerm && hits[index] ? hitPath(hits[index]) : undefined;
    updateRecent([term, ...recent.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 5));
    setText(term);
    setOpen(false);
    setActiveChoice(undefined);
    router.push(href ?? searchPath(term, tab, 1, sort, range));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setActiveChoice(undefined);
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && choices.length) {
      event.preventDefault();
      setOpen(true);
      const next = event.key === "ArrowDown" ? (active + 1) % choices.length
        : active <= 0 ? choices.length - 1 : active - 1;
      setActiveChoice(choices[next]);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    navigate(expanded && active < choices.length ? active : -1);
  }

  function option(index: number) {
    return {
      id: `${listId}-${index}`,
      role: "option",
      "aria-selected": active === index,
      className: styles.option,
      onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
      onClick: () => navigate(index),
    };
  }

  return (
    <form ref={root} className={styles.shell} role="search" onSubmit={submit}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      <input ref={input} type="search" role="combobox" aria-label="Search" autoComplete="off"
        aria-expanded={expanded} aria-controls={expanded ? listId : undefined} aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 && active < choices.length ? `${listId}-${active}` : undefined}
        className={styles.field} placeholder="Search…" maxLength={100} value={text}
        onFocus={focusSearch} onClick={focusSearch} onKeyDown={onKeyDown}
        onChange={(event) => { setText(event.target.value); setActiveChoice(undefined); setOpen(true); }} />
      <button type="submit" aria-label="Submit search"
        className={styles.searchIcon}>
        <BsSearch size={17} />
      </button>
      {expanded && (
        <div className={`${styles.panel} ${mobileOpen ? "" : "d-none d-lg-block"}`}>
          {query.length >= 2 && (
            <div role="status" className={
              !current || result.isPending || result.isError || hits.every((hit) => hit.kind === "blogs")
                ? styles.status : "visually-hidden"
            }>
              {!current || result.isPending ? "Searching…" : result.isError ? "Suggestions unavailable."
                : hits.every((hit) => hit.kind === "blogs") ? "No matching people or pages." : `${hits.length} suggestions.`}
            </div>
          )}
          {!query && <div className={styles.status}>Recent searches</div>}
          <div id={listId} role="listbox" aria-label={query ? "Search suggestions" : "Recent searches"} className={styles.options}>
            {query.length >= 2 ? (
              <>
                {hits.map((hit, index) => (
                  <button key={`${hit.kind}-${hit.id}`} type="button" tabIndex={-1} {...option(index)}>
                    <SearchHitLabel hit={hit} query={query} />
                  </button>
                ))}
                <button type="button" tabIndex={-1} {...option(hits.length)} className={`${styles.option} ${styles.seeAll}`}>
                  {tab === "all" ? "See all results" : `Search ${tab}`} <BsArrowRight aria-hidden="true" />
                </button>
              </>
            ) : recent.map((term, index) => (
              <div key={term} role="presentation" className={styles.recentRow}>
                <button type="button" tabIndex={-1} {...option(index)}>
                  <BsClockHistory aria-hidden="true" className="flex-shrink-0" /> {term}
                </button>
                <button type="button" className={`btn btn-sm ${styles.remove}`} aria-label={`Remove “${term}”`}
                  onClick={() => { updateRecent(recent.filter((item) => item !== term)); setActiveChoice(undefined); input.current?.focus(); }}>
                  <BsX size={20} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}