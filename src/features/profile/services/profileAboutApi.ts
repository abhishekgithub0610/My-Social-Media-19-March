import { baseClient } from "@/shared/api/baseClient";
import type { AboutDetails, ExperienceInput, ProfileAboutData, ProfileExperience } from "../types/profile";

const aboutPath = "/users/me/about";

export async function getMyProfileAbout() {
  const { data } = await baseClient.get<ProfileAboutData>(aboutPath);
  return data;
}

export async function saveAboutDetails(details: AboutDetails) {
  const { data } = await baseClient.put<AboutDetails>(`${aboutPath}/details`, details);
  return data;
}

export async function saveExperience(input: ExperienceInput, id?: string) {
  const response = id
    ? await baseClient.put<ProfileExperience>(`${aboutPath}/experience/${id}`, input)
    : await baseClient.post<ProfileExperience>(`${aboutPath}/experience`, input);
  return response.data;
}

export async function removeExperience(id: string) {
  await baseClient.delete(`${aboutPath}/experience/${id}`);
}
