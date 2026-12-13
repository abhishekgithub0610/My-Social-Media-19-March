import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { getProfileConnections } from "@/features/account/services/profilePrivacy";
import { getUserStats } from "@/features/users/services/userApi";
import { getUserFeed } from "@/features/post/services/postApi";

export type ProfileList = "posts" | "followers" | "following";

export function useProfileLists(owner: string, list: ProfileList | null) {
  const viewer = useAuthStore(state => state.user?.id);
  const key = ["buddies", viewer, "profile-lists", owner];
  const stats = useQuery({
    queryKey: [...key, "stats"],
    queryFn: () => getUserStats(owner),
    gcTime: 0,
  });
  const connections = useQuery({
    queryKey: [...key, list],
    queryFn: () => getProfileConnections(owner, list === "followers" ? "followers" : "following"),
    enabled: list === "followers" || list === "following",
    retry: false,
    gcTime: 0,
  });
  const posts = useInfiniteQuery({
    queryKey: [...key, "feed"],
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => (await getUserFeed(owner, pageParam, 10, signal)).result,
    getNextPageParam: (page, pages) => page.hasMore ? pages.length + 1 : undefined,
    enabled: list === "posts",
    gcTime: 0,
  });
  return { stats: stats.data, connections, posts };
}
