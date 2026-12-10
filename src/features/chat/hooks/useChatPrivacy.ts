import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getChatPrivacy, setChatPrivacy, unblockChatPerson } from "../services/chatApi";
import { refreshChatQueries } from "../signalr/ChatConnectionProvider";
import type { ChatPrivacy } from "../types/chat";

type PrivacyChange = { kind: "preference"; followingOnly: boolean } | { kind: "unblock"; personId: string };

export function useChatPrivacy(userId: string | undefined) {
  const client = useQueryClient();
  const key = ["messaging", userId, "privacy"];
  const privacy = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getChatPrivacy(signal),
    enabled: !!userId,
    retry: false,
  });

  const change = useMutation({
    mutationFn: (action: PrivacyChange) => action.kind === "preference"
      ? setChatPrivacy(action.followingOnly)
      : unblockChatPerson(action.personId),
    onSuccess: (_result, action) => {
      client.setQueryData<ChatPrivacy>(key, (current) => current && (
        action.kind === "preference"
          ? { ...current, followingOnly: action.followingOnly }
          : { ...current, blocked: current.blocked.filter((person) => person.id !== action.personId) }
      ));
      if (action.kind === "unblock") {
        void client.invalidateQueries({ queryKey: ["slambook", userId] });
        void refreshChatQueries(client, ["messaging", userId]);
      }
    },
  });

  return { privacy, change };
}
