"use client";

import Link from "next/link";
import { Card, CardBody } from "react-bootstrap";
import { useAuthRedirect } from "@/features/account/hooks/useAuthRedirect";
import FollowBuddyButton from "@/shared/components/ui/FollowBuddyButton";
import { useBuddy } from "../hooks/useBuddies";
import BuddyAvatar from "./BuddyAvatar";

export default function BuddyProfile({ id }: { id: string }) {
  useAuthRedirect();
  const { data: buddy, isError } = useBuddy(id);

  return (
    <Card>
      <CardBody>
        <Link href="/buddies">Back to Buddies</Link>
        {isError && <p className="mt-3 mb-0" role="alert">Couldn’t load this buddy.</p>}
        {!buddy && !isError && <p className="mt-3 mb-0" role="status">Loading profile…</p>}
        {buddy && (
          <>
            <div className="d-flex align-items-center gap-3 my-3">
              <BuddyAvatar buddy={buddy} />
              <h1 className="h4 mb-0 flex-grow-1">{buddy.displayName}</h1>
              {buddy.isOwner
                ? <Link href="/settings/account" className="btn btn-outline-primary btn-sm">Edit profile</Link>
                : <FollowBuddyButton buddy={buddy} />}
            </div>
            {buddy.aboutBuddy && <p className="mb-0">{buddy.aboutBuddy}</p>}
          </>
        )}
      </CardBody>
    </Card>
  );
}
