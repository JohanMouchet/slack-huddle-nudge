import { type ModalView, SlackAPIClient } from "slack-cloudflare-workers";
import type { ThreadParent } from "./nudge_logic";

export type SlackResult = { ok: boolean; error?: string };

export type RepliesResult = SlackResult & { messages?: ThreadParent[] };

export type PostMessageArgs = {
  channel: string;
  text: string;
  thread_ts?: string;
  unfurl_links?: boolean;
  unfurl_media?: boolean;
};

export interface SlackClient {
  replies(args: {
    channel: string;
    ts: string;
    limit: number;
  }): Promise<RepliesResult>;
  postMessage(args: PostMessageArgs): Promise<SlackResult>;
  join(args: { channel: string }): Promise<SlackResult>;
  openView(args: { trigger_id: string; view: ModalView }): Promise<SlackResult>;
}

type ApiResponse = { ok?: boolean; error?: string };

export async function settle<T extends ApiResponse>(
  call: () => Promise<T>,
): Promise<T | SlackResult> {
  try {
    const response = await call();
    if (response.ok) return response;
    return { ...response, ok: false, error: response.error ?? "unknown_error" };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function createSlackClient(
  token: string,
  api: SlackAPIClient = new SlackAPIClient(token, {
    throwSlackAPIError: false,
    retryHandlers: [],
  }),
): SlackClient {
  return {
    replies: (args) =>
      settle(() => api.conversations.replies(args)) as Promise<RepliesResult>,
    postMessage: (args) => settle(() => api.chat.postMessage(args)),
    join: (args) => settle(() => api.conversations.join(args)),
    openView: (args) => settle(() => api.views.open(args)),
  };
}
