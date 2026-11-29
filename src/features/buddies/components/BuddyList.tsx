"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, CardTitle } from "react-bootstrap";
import { useAuthRedirect } from "@/features/account/hooks/useAuthRedirect";
import { useBuddies } from "../hooks/useBuddies";
import BuddyRow from "./BuddyRow";

export default function BuddyList() {
  useAuthRedirect();
  const [tab, setTab] = useState<"following" | "suggestions">("suggestions");
  const buddies = useBuddies(tab);

  return (
    <Card className="border-0 shadow-sm rounded-4">
      <CardHeader className="border-0 pb-3">
        <CardTitle as="h1" className="fs-5 mb-3">Buddies</CardTitle>
        <div className="d-flex flex-wrap gap-2">
          <Button className="rounded-pill" variant={tab === "following" ? "primary" : "light"}
            aria-pressed={tab === "following"} onClick={() => setTab("following")}>
            Buddies You Follow
          </Button>
          <Button className="rounded-pill" variant={tab === "suggestions" ? "primary" : "light"}
            aria-pressed={tab === "suggestions"} onClick={() => setTab("suggestions")}>
            New Buddy Suggestions
          </Button>
        </div>
      </CardHeader>
      <CardBody>
        {buddies.isPending && <p role="status">Loading buddies…</p>}
        {buddies.isError && (
          <div role="alert">
            Couldn’t load buddies.{" "}
            <Button size="sm" onClick={() => void buddies.refetch()}>Retry</Button>
          </div>
        )}
        {buddies.data?.length === 0 && (
          <p className="mb-0 text-muted">
            {tab === "following" ? "You haven’t followed anyone yet." : "No buddy suggestions right now."}
          </p>
        )}
        {buddies.data?.map((buddy) => <BuddyRow key={buddy.id} buddy={buddy} />)}
      </CardBody>
    </Card>
  );
}
