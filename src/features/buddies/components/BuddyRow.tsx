import Link from "next/link";
import FollowBuddyButton from "@/shared/components/ui/FollowBuddyButton";
import type { BuddyType } from "@/shared/types/BuddyType";
import BuddyAvatar from "./BuddyAvatar";

export default function BuddyRow({ buddy }: { buddy: BuddyType }) {
  return (
    <div className="d-flex align-items-start gap-3 py-3 border-bottom">
      <BuddyAvatar buddy={buddy} />
      <div className="flex-grow-1 overflow-hidden">
        <Link href={`/buddies/${buddy.id}`} className="fw-semibold">
          {buddy.displayName}
        </Link>
        {buddy.aboutBuddy && <p className="mb-0 small text-muted text-truncate">{buddy.aboutBuddy}</p>}
      </div>
      <FollowBuddyButton buddy={buddy} />
    </div>
  );
}
