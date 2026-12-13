"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";

import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/features/notification/services/notificationApi";

export function useNotificationCounts() {
  const viewerId = useAuthStore((state) => state.isHydrated ? state.user?.id : undefined);
  const { data: unreadCountResponse } = useQuery({
    queryKey: ["notification-unread-count", viewerId],
    enabled: Boolean(viewerId),

    queryFn: getUnreadNotificationCount,

    staleTime: 60 * 1000,
    refetchOnWindowFocus: "always",
    refetchInterval: 30_000,
    retry: 1,
  });

  return unreadCountResponse?.result ?? { count: 0 };
}

export function useNotification(standalone: boolean) {
  const queryClient = useQueryClient();
  const viewerId = useAuthStore((state) => state.isHydrated ? state.user?.id : undefined);

  const {
    data: notificationResponse,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["notifications", viewerId, "all", standalone ? "page" : "dropdown"],
    enabled: Boolean(viewerId),

    queryFn: () => getNotifications(1, standalone ? 50 : 10),

    staleTime: 60 * 1000,
    refetchOnWindowFocus: "always",
    refetchInterval: 30_000,
    retry: 1,
  });

  const notifications = notificationResponse?.result ?? [];

  const { count: unreadCount } = useNotificationCounts();

  const refreshNotifications = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["notifications"],
      }),

      queryClient.invalidateQueries({
        queryKey: ["notification-unread-count", viewerId],
      }),
    ]);
  };

  const markAsReadMutation = useMutation({
    mutationFn: markNotificationAsRead,

    onSuccess: refreshNotifications,
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: markAllNotificationsAsRead,

    onSuccess: refreshNotifications,
  });

  return {
    notifications,
    isLoading,
    isError,
    unreadCount,
    markAsReadMutation,
    markAllAsReadMutation,
  };
}
