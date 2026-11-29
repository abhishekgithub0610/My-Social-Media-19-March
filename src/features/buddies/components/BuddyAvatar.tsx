import Image from "next/image";
import type { BuddyType } from "@/shared/types/BuddyType";
import fallback from "@/assets/images/avatar/07.jpg";

export default function BuddyAvatar({ buddy }: { buddy: BuddyType }) {
  const apiRoot = process.env.NEXT_PUBLIC_API_URL?.replace(/\/?api\/?$/i, "").replace(/\/$/, "");
  return (
    <Image
      className="rounded-circle object-fit-cover flex-shrink-0"
      src={buddy.buddyImageUrl ? `${apiRoot ?? ""}/${buddy.buddyImageUrl}` : fallback}
      alt=""
      width={48}
      height={48}
      unoptimized
    />
  );
}
