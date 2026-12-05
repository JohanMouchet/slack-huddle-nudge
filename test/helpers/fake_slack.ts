import type {
  PostMessageArgs,
  RepliesResult,
  SlackClient,
  SlackResult,
} from "../../src/slack_client";

export type SlackCall =
  | { method: "replies"; args: { channel: string; ts: string; limit: number } }
  | { method: "postMessage"; args: PostMessageArgs }
  | { method: "join"; args: { channel: string } }
  | { method: "openView"; args: Parameters<SlackClient["openView"]>[0] };

type Responders = {
  replies?: (args: { limit: number }) => RepliesResult;
  postMessage?: (args: PostMessageArgs) => SlackResult;
  join?: () => SlackResult;
  openView?: () => SlackResult;
};

const ok = (): SlackResult => ({ ok: true });

export function fakeSlack(responders: Responders = {}) {
  const calls: SlackCall[] = [];
  const unexpected = (method: string): never => {
    throw new Error(`Unexpected Slack call: ${method}`);
  };
  const client: SlackClient = {
    async replies(args) {
      calls.push({ method: "replies", args });
      return (responders.replies ?? (() => unexpected("replies")))(args);
    },
    async postMessage(args) {
      calls.push({ method: "postMessage", args });
      return (responders.postMessage ?? ok)(args);
    },
    async join(args) {
      calls.push({ method: "join", args });
      return (responders.join ?? ok)();
    },
    async openView(args) {
      calls.push({ method: "openView", args });
      return (responders.openView ?? ok)();
    },
  };
  return {
    client,
    calls,
    methods: () => calls.map((call) => call.method),
    posts: () =>
      calls.flatMap((call) =>
        call.method === "postMessage" ? [call.args] : [],
      ),
  };
}

export const threadTs = "1700000000.000100";

export function threadMessages(starter: string, ...repliers: string[]) {
  return [
    { ts: threadTs, user: starter },
    ...repliers.map((user, index) => ({
      ts: `1700000000.${String(200 + index).padStart(6, "0")}`,
      user,
    })),
  ];
}

export function parentOnly(
  starter: string,
  replyCount: number,
  replyUsers: string[],
) {
  return [
    {
      ts: threadTs,
      user: starter,
      reply_count: replyCount,
      reply_users_count: replyUsers.length,
      reply_users: replyUsers,
    },
  ];
}

export function memoryLog() {
  const lines: string[] = [];
  return {
    lines,
    info: (line: string) => lines.push(`info ${line}`),
    error: (line: string) => lines.push(`error ${line}`),
  };
}
