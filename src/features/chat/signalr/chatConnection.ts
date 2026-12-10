import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { getAccessToken } from "@/features/account/store/authStore";
import { baseClient } from "@/shared/api/baseClient";

export const chatApiOrigin = (baseClient.defaults.baseURL ?? "/api").replace(/\/?api\/?$/i, "");

export function createChatConnection() {
  return new HubConnectionBuilder()
    .withUrl(`${chatApiOrigin}/hubs/messaging`, { accessTokenFactory: () => getAccessToken() ?? "" })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.None)
    .build();
}
