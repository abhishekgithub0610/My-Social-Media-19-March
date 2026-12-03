import type { Metadata } from "next";
import ProfileAbout from "@/features/profile/components/ProfileAbout";

export const metadata: Metadata = { title: "About" };

export default function UserProfileAboutPage() {
  return <ProfileAbout />;
}
