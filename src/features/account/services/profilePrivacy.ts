import { baseClient } from "@/shared/api/baseClient";
import type { BuddyType } from "@/shared/types/BuddyType";

export type Audience = "onlyMe" | "friends" | "public";
export type Privacy = Record<"posts" | "followers" | "following", Audience>;

export async function getPrivacy() {
  return (await baseClient.get<Privacy>("/profile-privacy")).data;
}

export async function savePrivacy(settings: Privacy) {
  return (await baseClient.put<Privacy>("/profile-privacy", settings)).data;
}

export async function getProfileConnections(owner: string, list: "followers" | "following") {
  return (await baseClient.get<BuddyType[]>(`/profile-privacy/${encodeURIComponent(owner)}/${list}`)).data;
}
