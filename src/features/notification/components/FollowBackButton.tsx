"use client";

import { Button } from "react-bootstrap";
import { useBuddyFollow } from "@/features/buddies/hooks/useBuddies";

export default function FollowBackButton({
  actorId,
  actorName,
  isFollowing,
}: {
  actorId: string;
  actorName: string;
  isFollowing: boolean;
}) {
  const follow = useBuddyFollow(actorId);

  if (isFollowing) return <span className="d-block small text-muted mt-1">Following</span>;

  return (
    <div className="mt-1">
      <Button
        type="button"
        size="sm"
        aria-label={`Follow back ${actorName}`}
        disabled={follow.isPending}
        onClick={() => follow.mutate(true)}
      >
        {follow.isPending ? "Following…" : "Follow back"}
      </Button>
      {follow.isError && <div className="small text-danger" role="alert">Couldn’t follow back. Try again.</div>}
    </div>
  );
}
