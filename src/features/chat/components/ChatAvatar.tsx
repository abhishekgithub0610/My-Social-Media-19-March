import Image from "next/image";
import { chatApiOrigin } from "../signalr/chatConnection";
import type { ChatPerson } from "../types/chat";
export default function ChatAvatar({ person, size = 48 }: { person: ChatPerson; size?: number }) {
  if (person.avatar) {
    const path = person.avatar.replace(/^\/+/, "");
    const source = /^https?:\/\//i.test(person.avatar)
      ? person.avatar
      : `${chatApiOrigin}/${path.includes("/") ? path : `images/profile-picture/users/${encodeURIComponent(path)}`}`;
    return <Image src={source} alt="" width={size} height={size} unoptimized
      className="rounded-circle object-fit-cover flex-shrink-0"
      style={{ width: size, height: size }} />;
  }
  const initials = person.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("");
  return <span aria-hidden="true"
    className="rounded-circle bg-primary bg-opacity-10 text-primary d-inline-grid align-items-center text-center fw-semibold flex-shrink-0"
    style={{ width: size, height: size }}>{initials || "?"}</span>;
}


