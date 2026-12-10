"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { refreshChatQueries } from "@/features/chat/signalr/ChatConnectionProvider";
import { baseClient } from "@/shared/api/baseClient";

interface BlockedUser {
  id: string;
  name: string;
}

export function useBlockedUsers(loadList = true) {
  const userId = useAuthStore((state) => state.user?.id);
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["blocked-users", userId],
    queryFn: async ({ signal }) =>
      (await baseClient.get<BlockedUser[]>("/users/blocked", { signal })).data,
    enabled: loadList && !!userId,
  });
  const change = useMutation({
    mutationFn: async ({ personId, blocked }: { personId: string; blocked: boolean }) => {
      const url = `/users/blocked/${encodeURIComponent(personId)}`;
      await (blocked ? baseClient.put(url) : baseClient.delete(url));
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "messaging" }, { cancelRefetch: false }),
        refreshChatQueries(client, ["messaging", userId]),
      ]);
    },
  });

  return { userId, list, change };
}
