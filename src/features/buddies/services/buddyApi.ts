import { baseClient } from "@/shared/api/baseClient";
import type { BuddyType } from "@/shared/types/BuddyType";
import type { ApiResponse } from "@/shared/types/api";

function unwrap<T>(data: ApiResponse<T>): T {
  if (!data.isSuccess) {
    throw new Error(data.errors?.[0]?.message || data.message || "The Buddies request failed.");
  }
  return data.result;
}

export async function getBuddies(tab: "followers" | "following" | "suggestions", signal?: AbortSignal) {
  const { data } = await baseClient.get<ApiResponse<BuddyType[]>>(`/buddies/${tab}`, { signal });
  return unwrap(data);
}

export async function getBuddyById(id: string) {
  const { data } = await baseClient.get<ApiResponse<BuddyType>>(`/buddies/${id}`);
  return unwrap(data);
}

export async function setBuddyFollow(id: string, follow: boolean) {
  const path = `/buddies/${id}/follow`;
  const { data } = follow
    ? await baseClient.post<ApiResponse<null>>(path)
    : await baseClient.delete<ApiResponse<null>>(path);
  unwrap(data);
}
