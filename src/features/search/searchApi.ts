import { baseClient } from "@/shared/api/baseClient";
import type { ApiResponse } from "@/shared/types/api";
import { blogPath } from "@/features/blog/services/blogPaths";

export const searchTabs = ["all", "people", "pages", "posts", "blogs"] as const;
export type SearchTab = (typeof searchTabs)[number];
export type SearchScope = SearchTab | "suggestions";
export type SearchSort = "relevance" | "newest";

export const searchRanges = { any: "Any time", week: "Past week", month: "Past month", year: "Past year" } as const;
export type SearchRange = keyof typeof searchRanges;

export function supportsContentOptions(tab: SearchTab) {
  return tab === "posts" || tab === "blogs";
}

export function searchSortFromParam(tab: SearchTab, value: unknown): SearchSort {
  return supportsContentOptions(tab) && value === "newest" ? "newest" : "relevance";
}

export function searchRangeFromParam(tab: SearchTab, value: unknown): SearchRange {
  return supportsContentOptions(tab) && (value === "week" || value === "month" || value === "year") ? value : "any";
}

export function searchTabFromParam(value: unknown): SearchTab {
  return searchTabs.find((tab) => tab === value) ?? "all";
}

export type SearchHit = {
  id: string;
  kind: Exclude<SearchTab, "all">;
  title: string;
  subtitle?: string | null;
  matchedName?: string | null;
  excerpt?: string | null;
  image?: string | null;
  publishedAt?: string | null;
};

export async function search(q: string, scope: SearchScope, page: number, sort: SearchSort, range: SearchRange, signal: AbortSignal) {
  const { data } = await baseClient.get<ApiResponse<{ items: SearchHit[]; hasMore: boolean; suggestedQuery?: string | null }>>(
    "/search", { params: { q, scope, page, sort, range }, signal },
  );
  if (!data.isSuccess || !Array.isArray(data.result?.items)) {
    throw new Error("Search is unavailable.");
  }
  return data.result;
}

export function searchPath(query: string, tab: SearchTab = "all", page = 1, sort: SearchSort = "relevance", range: SearchRange = "any") {
  const params = new URLSearchParams({ q: query });
  if (tab !== "all") params.set("tab", tab);
  if (page > 1) params.set("page", String(page));
  if (supportsContentOptions(tab) && sort === "newest") params.set("sort", sort);
  if (supportsContentOptions(tab) && range !== "any") params.set("range", range);
  return `/search?${params}`;
}

export function hitPath(hit: SearchHit) {
  switch (hit.kind) {
    case "people": return `/buddies/${encodeURIComponent(hit.id)}`;
    case "pages": return `/profile/page?pageId=${encodeURIComponent(hit.id)}`;
    case "blogs": return blogPath(hit);
    case "posts": return `/posts/${encodeURIComponent(hit.id)}`;
  }
}
