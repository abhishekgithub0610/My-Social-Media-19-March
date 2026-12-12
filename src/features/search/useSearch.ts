"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { search, type SearchScope, type SearchSort, type SearchRange } from "./searchApi";

export function useSearch(
  query: string,
  scope: SearchScope,
  { page = 1, enabled = true, sort = "relevance", range = "any" }:
  { page?: number; enabled?: boolean; sort?: SearchSort; range?: SearchRange } = {},
) {
  const userId = useAuthStore((state) => state.user?.id);

  return useQuery({
    queryKey: ["global-search", userId, query, scope, page, sort, range],
    queryFn: ({ signal }) => search(query, scope, page, sort, range, signal),
    enabled: Boolean(userId) && enabled && query.length >= 2,
    staleTime: 30_000,
    retry: false,
  });
}
