"use client";

import AboutCard from "@/shared/components/ui/AboutCard";
import type { UserProfileType } from "@/features/users/types/user";
import { BsCalendarDate, BsEnvelope } from "react-icons/bs";

import { formatBirthday } from "../utils/formatBirthday";

export default function UserAboutCard({ user }: { user: UserProfileType }) {
  return (
    <AboutCard
      description={user.bio}
      details={[
        {
          label: "Born",
          value: formatBirthday(user.dateOfBirth),
          icon: <BsCalendarDate />,
        },
        { label: "Email", value: user.email, icon: <BsEnvelope /> },
      ]}
    />
  );
}
