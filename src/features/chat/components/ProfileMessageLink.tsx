"use client";

import Link from "next/link";
import { useCanMessagePerson } from "../hooks/useChat";

export default function ProfileMessageLink({ personId }: { personId: string }) {
  const available = useCanMessagePerson(personId);
  if (!available) return null;

  return (
    <Link className="btn btn-outline-primary btn-sm"
      href={{ pathname: "/messages", query: { person: personId } }}>
      Message
    </Link>
  );
}
