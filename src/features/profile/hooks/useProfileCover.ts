import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { prepareCover, readCover, saveCover, type Cover } from "../services/profileCover";

const coverKey = (id?: string) => ["users", id, "cover"] as const;

export function useSavedProfileCover(id?: string) {
  return useQuery({
    queryKey: coverKey(id), enabled: Boolean(id), queryFn: ({ signal }) => readCover(signal),
    staleTime: 60_000, retry: 1,
  });
}

export function useProfileCover(id: string, owner: boolean) {
  const client = useQueryClient();
  const queryKey = coverKey(id);
  const [draft, setDraft] = useState<Cover | null>();
  const saved = useSavedProfileCover(owner ? id : undefined);
  const prepare = useMutation({ mutationFn: prepareCover, onSuccess: cover => setDraft(cover) });
  const save = useMutation({
    mutationFn: saveCover,
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: cover => {
      client.setQueryData(queryKey, cover);
      setDraft(undefined);
      prepare.reset();
    },
  });
  function cancel() {
    setDraft(undefined);
    prepare.reset();
    save.reset();
  }
  return { saved, draft, setDraft, prepare, save, cancel };
}
