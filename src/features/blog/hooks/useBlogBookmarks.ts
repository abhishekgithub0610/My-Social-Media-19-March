"use client";

import { isAxiosError } from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { listBlogBookmarks, setBlogBookmark } from "../services/blogApi";
import { useBlogLocalStorage } from "./useBlogLocalStorage";

export function useSavedBlogIds() {
  const userId = useAuthStore((state) => state.user?.id);
  const hasToken = useAuthStore((state) => Boolean(state.accessToken));
  const legacy = useBlogLocalStorage("saved");
  const queryKey = ["blogs", "bookmarks", userId] as const;
  return useQuery({
    queryKey,
    enabled: Boolean(userId) && hasToken,
    staleTime: 15000,
    queryFn: async ({ signal }) => {
      const ids = await listBlogBookmarks(signal);
      const previous = legacy.read();
      if (!previous) return ids;

      let olderIds: unknown;
      try { olderIds = JSON.parse(previous); } catch { olderIds = []; }
      if (Array.isArray(olderIds)) {
        for (const id of olderIds.slice().reverse()) {
          signal.throwIfAborted();
          if (useAuthStore.getState().user?.id !== userId) throw new Error("Account changed.");
          if (typeof id !== "string" || ids.includes(id)) continue;
          try {
            await setBlogBookmark(id, true, signal);
            ids.unshift(id);
          } catch (error) {
            if (!isAxiosError(error) || ![400, 404].includes(error.response?.status ?? 0)) throw error;
          }
        }
      }
      if (legacy.read() === previous) legacy.write(null);
      return ids;
    },
  });
}

export function useChangeBlogBookmark() {
  const userId = useAuthStore((state) => state.user?.id);
  const client = useQueryClient();
  const queryKey = ["blogs", "bookmarks", userId] as const;
  return useMutation({
    mutationFn: ({ id, saved }: { id: string; saved: boolean }) => setBlogBookmark(id, saved),
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: (_, { id, saved }) => {
      client.setQueryData<string[]>(queryKey, (old = []) =>
        saved ? [id, ...old.filter((item) => item !== id)] : old.filter((item) => item !== id),
      );
      void client.invalidateQueries({ queryKey });
    },
  });
}
