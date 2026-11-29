"use client";

import { useQuery } from "@tanstack/react-query";
import { getUserById } from "@/features/users/services/userApi";

export function useProfile(userId?: string) {
  return useQuery({
    queryKey: ["users", userId, "profile"],
    queryFn: () => getUserById(userId!),
    enabled: Boolean(userId),
  });
}
