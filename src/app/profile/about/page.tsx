"use client";

import UserAboutCard from "@/features/profile/components/UserAboutCard";
import { useProfile } from "@/features/profile/hooks/useProfile";
import { useAuthStore } from "@/features/account/store/authStore";
import { Container } from "react-bootstrap";

export default function ProfileAboutPage() {
  const userId = useAuthStore((state) => state.user?.id);
  const { data: user, isError } = useProfile(userId);

  return (
    <Container className="py-4">
      {user ? (
        <UserAboutCard user={user} />
      ) : (
        <p role="status">
          {isError ? "Unable to load profile." : "Loading profile..."}
        </p>
      )}
    </Container>
  );
}
