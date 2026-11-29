"use client";

import { Button } from "react-bootstrap";
import type { BuddyType } from "@/shared/types/BuddyType";
import { useBuddyFollow } from "@/features/buddies/hooks/useBuddies";

export default function FollowBuddyButton({
  buddy,
}: {
  buddy: Pick<BuddyType, "id" | "isFollowing" | "isOwner">;
}) {
  const mutation = useBuddyFollow(buddy.id);
  if (buddy.isOwner) return null;

  return (
    <div>
      <Button
        type="button"
        size="sm"
        variant={buddy.isFollowing ? "outline-secondary" : "primary"}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(!buddy.isFollowing)}
      >
        {mutation.isPending ? "Saving…" : buddy.isFollowing ? "Unfollow" : "Follow"}
      </Button>
      {mutation.isError && (
        <small className="d-block text-danger" role="alert">
          Couldn’t update the follow. Try again.
        </small>
      )}
    </div>
  );
}
