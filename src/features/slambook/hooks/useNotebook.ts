import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notebookService } from "../services/notebookService";

export function useNotebook(actorId: string, invitationId: string | undefined, pickerOpen: boolean, privacyOpen: boolean, followUpId?: string) {
  const client = useQueryClient();
  const scope = ["slambook", actorId];
  const books = useQuery({
    queryKey: [...scope, "books"],
    queryFn: ({ signal }) => notebookService.books(signal),
  });
  const invitations = useQuery({
    queryKey: [...scope, "invitations"],
    queryFn: ({ signal }) => notebookService.invitations(signal),
    refetchInterval: 30_000,
  });
  const contacts = useQuery({
    queryKey: [...scope, "contacts"],
    queryFn: ({ signal }) => notebookService.contacts(signal),
    enabled: pickerOpen,
  });
  const detail = useQuery({
    queryKey: [...scope, "invitation", invitationId],
    queryFn: ({ signal }) => notebookService.invitation(invitationId!, signal),
    enabled: Boolean(invitationId),
    gcTime: 0,
  });
  const privacy = useQuery({
    queryKey: [...scope, "privacy"],
    queryFn: ({ signal }) => notebookService.privacy(signal),
    enabled: privacyOpen,
  });
  const followUp = useQuery({
    queryKey: [...scope, "followUp", followUpId],
    queryFn: ({ signal }) => notebookService.followUp(followUpId!, signal),
    enabled: Boolean(followUpId),
    gcTime: 0,
  });
  const change = useMutation({
    mutationFn: notebookService.change,
    onSuccess: (_result, action) => Promise.all([
      client.invalidateQueries({ queryKey: scope }),
      ...(action.type === "block" || action.type === "unblock"
        ? [client.invalidateQueries({ queryKey: ["messaging", actorId] })] : []),
    ]),
    onError: (_error, action) => {
      if (action.type === "save" && action.book.version) {
        return client.invalidateQueries({ queryKey: [...scope, "books"] });
      }
    },
  });
  return { books, invitations, contacts, detail, privacy, followUp, change };
}
