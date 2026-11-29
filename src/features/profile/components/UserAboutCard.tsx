"use client";

import AboutCard from "@/shared/components/ui/AboutCard";
import type { UserProfileType } from "@/features/users/types/user";
import { BsCalendarDate, BsEnvelope } from "react-icons/bs";

function formatBirthday(value?: string) {
  const calendarDate = value?.match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0];
  if (!calendarDate) return undefined;

  const birthday = new Date(calendarDate);
  if (Number.isNaN(birthday.getTime())) return undefined;

  return new Intl.DateTimeFormat("en", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(birthday);
}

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
