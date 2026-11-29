"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/features/account/store/authStore";
import { BlogSignIn } from "@/shared/components/ui/BlogDisplay";

export default function BlogLayout({ children }: { children: ReactNode }) {
  const isSignedIn = useAuthStore((state) => Boolean(state.accessToken));
  const isList = usePathname() === "/blogs";

  return (
    <div className="container pb-4">
      {isSignedIn && isList ? children : (
        <div className="row justify-content-center">
          <div className="col-lg-8">{isSignedIn ? children : <BlogSignIn />}</div>
        </div>
      )}
    </div>
  );
}
