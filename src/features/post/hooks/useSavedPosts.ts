import { useInfiniteQuery } from "@tanstack/react-query";
import { queryKeys } from "@/config/queryKeys";
import { getSavedPosts } from "@/features/post/services/postApi";

export function useSavedPosts(userId: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.savedPosts(userId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const response = await getSavedPosts(pageParam, signal);
      if (!response.isSuccess || !response.result) throw new Error("Could not load saved posts.");
      return response.result;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}
