import type { StaticImageData } from "next/image";

export type ProfilePanelLink = {
  name: string;
  link: string;
  image?: string | StaticImageData;
  icon?: "messages" | "notifications" | "saved" | "feed" | "buddies" | "thinking" | "slambook" | "pages" | "settings";
};

export type AboutDetails = {
  location: string | null;
  relationshipStatus: string | null;
  education: string | null;
};

export type ExperienceInput = {
  company: string;
  role: string;
  startDate: string;
  endDate: string | null;
};

export type ProfileExperience = ExperienceInput & { id: string };

export type ProfileAboutData = {
  details: AboutDetails;
  experience: ProfileExperience[];
};
