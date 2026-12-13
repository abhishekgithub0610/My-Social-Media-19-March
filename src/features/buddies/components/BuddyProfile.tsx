"use client";

import Link from "next/link";
import { Card, CardBody } from "react-bootstrap";
import { useAuthRedirect } from "@/features/account/hooks/useAuthRedirect";
import { useBlockedUsers } from "@/features/account/hooks/useBlockedUsers";
import FollowBuddyButton from "@/shared/components/ui/FollowBuddyButton";
import ProfileMessageLink from "@/features/chat/components/ProfileMessageLink";
import { useBuddy } from "../hooks/useBuddies";
import BuddyAvatar from "./BuddyAvatar";
import ProfileLists from "@/shared/components/layout/ProfileLists";

export default function BuddyProfile({ id }: { id: string }) {
  useAuthRedirect();
  const { data: buddy, isError } = useBuddy(id);
  const { change } = useBlockedUsers(false);

  return (
    <Card>
      <CardBody>
        <Link href="/buddies">Back to Buddies</Link>
        {change.isSuccess && <p className="mt-3 mb-0" role="status">User blocked.</p>}
        {change.isError && <p className="mt-3 mb-0" role="alert">Could not block this user. Try again.</p>}
        {isError && <p className="mt-3 mb-0" role="alert">Couldn’t load this buddy.</p>}
        {!buddy && !isError && <p className="mt-3 mb-0" role="status">Loading profile…</p>}
        {buddy && (
          <>
            <div className="d-flex align-items-center gap-3 my-3">
              <BuddyAvatar buddy={buddy} />
              <h1 className="h4 mb-0 flex-grow-1">{buddy.displayName}</h1>
              {buddy.isOwner
                ? <Link href="/settings/account" className="btn btn-outline-primary btn-sm">Edit profile</Link>
                : (
                  <div className="d-flex flex-wrap justify-content-end gap-2">
                    <ProfileMessageLink personId={buddy.id} />
                    <FollowBuddyButton buddy={buddy} />
                    <button type="button" className="btn btn-outline-danger btn-sm" disabled={change.isPending}
                      onClick={() => {
                        if (window.confirm(`Block ${buddy.displayName} across the app?`)) {
                          change.mutate({ personId: buddy.id, blocked: true });
                        }
                      }}>
                      Block user
                    </button>
                  </div>
                )}
            </div>
            {buddy.aboutBuddy && <p className="mb-0">{buddy.aboutBuddy}</p>}
            {!buddy.isOwner && <ProfileLists key={buddy.id} owner={buddy.id} />}
          </>
        )}
      </CardBody>
    </Card>
  );
}
