import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "../store/authStore";
import { getPrivacy, savePrivacy } from "../services/profilePrivacy";

export function useProfilePrivacy() {
  const id = useAuthStore(state => state.user?.id);
  const client = useQueryClient();
  const queryKey = ["profile-privacy", id];
  const settings = useQuery({ queryKey, queryFn: getPrivacy, enabled: !!id });
  const save = useMutation({
    mutationFn: savePrivacy,
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: data => client.setQueryData(queryKey, data),
  });
  return { id, settings, save };
}
