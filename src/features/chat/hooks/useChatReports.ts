import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { listChatReports, resolveChatReport } from "../services/chatApi";
import type { ChatReport } from "../types/chat";

export function useChatReports(adminId: string, resolved: boolean) {
  const queryClient = useQueryClient();
  const scope = ["message-reports", adminId];
  const queryKey = [...scope, resolved];
  const reports = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => listChatReports(pageParam, resolved, signal),
    initialPageParam: 1,
    getNextPageParam: (page, _pages, pageNumber) => page.length === 20 ? pageNumber + 1 : undefined,
    gcTime: 0,
    retry: false,
  });
  const resolve = useMutation({
    mutationFn: resolveChatReport,
    onSuccess: async (_response, { id }) => {
      queryClient.setQueryData<InfiniteData<ChatReport[], number>>(queryKey, (cached) => cached && ({
        ...cached,
        pages: cached.pages.map((page) => page.filter((report) => report.id !== id)),
      }));
      await queryClient.invalidateQueries({ queryKey: scope });
    },
  });

  return { reports, resolve };
}
