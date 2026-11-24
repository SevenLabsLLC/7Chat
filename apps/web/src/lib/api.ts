import { SevenChatClient } from "@7chat/sdk";

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? "";

export const api = new SevenChatClient({ baseUrl });
