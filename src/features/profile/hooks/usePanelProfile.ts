import { useQuery } from "@tanstack/react-query";
import { getUserById } from "@/features/users/services/userApi";
import { useProfileAbout } from "./useProfileAbout";

export function usePanelProfile(id?: string) {
  const { data: profile, isPending } = useQuery({
    queryKey: ["users", id, "panel"],
    queryFn: () => getUserById(id!),
    enabled: Boolean(id),
  });
  const { data } = useProfileAbout(Boolean(id));
  const job = data?.experience.find(item => !item.endDate);
  const subtitle = job ? [job.role, job.company].filter(Boolean).join(" at ") : null;
  const username = profile?.userNameSlug?.trim().replace(/^@+/, "");
  const root = process.env.NEXT_PUBLIC_API_URL?.replace(/\/?api\/?$/i, "").replace(/\/$/, "") ?? "";
  const path = profile?.profilePicture;
  const picture = path && !path.endsWith("/") ? root + "/" + path.replace(/^\//, "") : null;
  const missing = profile ? [
    !profile.fullName?.trim() && "name",
    !picture && "profile photo",
    !profile.bio?.trim() && "bio",
  ].filter(Boolean) : [];
  const completion = missing.length
    ? { percent: Math.round((3 - missing.length) * 100 / 3), next: missing[0] }
    : null;
  return { completion, profile, subtitle, picture, username, isPending };
}
