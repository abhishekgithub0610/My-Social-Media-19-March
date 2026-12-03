"use client";

import { useQuery } from "@tanstack/react-query";
import { getInterests, getMyInterests } from "@/features/interests/services/interestApi";

export function useProfileInterests(enabled: boolean) {
  const catalog = useQuery({ queryKey: ["interests", "catalog"], queryFn: getInterests, enabled });
  const saved = useQuery({ queryKey: ["interests", "me"], queryFn: getMyInterests, enabled });
  const selectedIds = new Set(saved.data?.result?.interestIds);

  return {
    interests: catalog.data?.result?.filter(({ id }) => selectedIds.has(id)) ?? [],
    isLoading: catalog.isLoading || saved.isLoading,
    isError: catalog.isError || saved.isError || catalog.data?.success === false || saved.data?.success === false,
  };
}
