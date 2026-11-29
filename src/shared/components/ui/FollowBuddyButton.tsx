"use client";

import { Button } from "react-bootstrap";
import { BsPersonCheckFill, BsPlus } from "react-icons/bs";
import type { BuddyType } from "@/shared/types/BuddyType";
import { useBuddyFollow } from "@/features/buddies/hooks/useBuddies";

export default function FollowBuddyButton({
  buddy,
  compactLabel,
}: {
  buddy: Pick<BuddyType, "id" | "isFollowing" | "isOwner">;
  compactLabel?: string;
}) {
  const mutation = useBuddyFollow(buddy.id);
  if (buddy.isOwner) return null;

  const action = buddy.isFollowing ? "Unfollow" : "Follow";
  const variant = compactLabel
    ? (buddy.isFollowing ? "primary" : "primary-soft")
    : (buddy.isFollowing ? "outline-secondary" : "primary");

  return (
    <div>
      <Button
        type="button"
        size="sm"
        variant={variant}
        className={compactLabel ? "rounded-circle icon-md flex-centered" : undefined}
        aria-label={compactLabel ? `${action} ${compactLabel}` : undefined}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate(!buddy.isFollowing)}
      >
        {compactLabel
          ? (buddy.isFollowing ? <BsPersonCheckFill aria-hidden="true" /> : <BsPlus size={18} aria-hidden="true" />)
          : (mutation.isPending ? "Saving..." : action)}
      </Button>
      {mutation.isError && (
        <small className="d-block text-danger" role="alert">
          Couldn’t update the follow. Try again.
        </small>
      )}
    </div>
  );
}
