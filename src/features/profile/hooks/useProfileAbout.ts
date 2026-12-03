"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/features/account/store/authStore";
import { getMyProfileAbout, removeExperience, saveAboutDetails, saveExperience } from "../services/profileAboutApi";
import type { ExperienceInput } from "../types/profile";

function useAboutKey() {
  const userId = useAuthStore((state) => state.user?.id);
  return ["users", userId, "about"] as const;
}

export function useProfileAbout(enabled: boolean) {
  const queryKey = useAboutKey();
  return useQuery({ queryKey, queryFn: getMyProfileAbout, enabled: enabled && Boolean(queryKey[1]) });
}

export function useProfileAboutActions() {
  const queryKey = useAboutKey();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  return {
    details: useMutation({ mutationFn: saveAboutDetails, onSuccess: refresh }),
    experience: useMutation({
      mutationFn: ({ input, id }: { input: ExperienceInput; id?: string }) => saveExperience(input, id),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: removeExperience, onSuccess: refresh }),
  };
}
