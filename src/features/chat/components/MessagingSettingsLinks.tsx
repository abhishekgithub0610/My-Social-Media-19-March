"use client";

import Link from "next/link";
import { useAuthStore } from "@/features/account/store/authStore";

export default function MessagingSettingsLinks({ onNavigate }: { onNavigate?: () => void }) {
  const admin = useAuthStore((state) => state.user?.role === "Admin");

  return (
    <div className="d-flex flex-wrap gap-3 small mb-3">
      <Link href="/settings/blocked-users" onNavigate={onNavigate}>Manage blocked users</Link>
      {admin && <Link href="/messages/reports" onNavigate={onNavigate}>Message reports</Link>}
    </div>
  );
}
