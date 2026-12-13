import { queryKeys } from "@/config/queryKeys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { getBuddies, getBuddyById, setBuddyFollow } from "../services/buddyApi";
import type { BuddyType } from "@/shared/types/BuddyType";

function useBuddyViewer() {
  const userId = useAuthStore((state) => state.user?.id);
  const hydrated = useAuthStore((state) => state.isHydrated);
  return { userId, enabled: hydrated && Boolean(userId) };
}

export function useBuddies(tab: "followers" | "following" | "suggestions") {
  const { userId, enabled } = useBuddyViewer();
  return useQuery({
    queryKey: ["buddies", userId, "list", tab],
    queryFn: () => getBuddies(tab),
    enabled,
  });
}

export function useBuddy(id: string) {
  const { userId, enabled } = useBuddyViewer();
  return useQuery({
    queryKey: ["buddies", userId, "detail", id],
    queryFn: () => getBuddyById(id),
    enabled: enabled && Boolean(id),
  });
}

export function useBuddyFollow(id: string) {
  const { userId } = useBuddyViewer();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (follow: boolean) => setBuddyFollow(id, follow),
    onSuccess: async (__, isFollowing) => {
      client.setQueryData<BuddyType>(["buddies", userId, "detail", id], (buddy) =>
        buddy && { ...buddy, isFollowing },
      );
      await Promise.all([
        client.invalidateQueries({ queryKey: ["buddies", userId] }),
        client.invalidateQueries({ queryKey: ["notifications"] }),
        client.invalidateQueries({ queryKey: queryKeys.userStats(userId ?? "") }),
      ]);
    },
  });
}
