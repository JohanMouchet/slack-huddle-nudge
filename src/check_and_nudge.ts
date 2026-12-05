import type { Deps } from "./deps";
import {
  decide,
  decideBeforeReading,
  expiryTimestamp,
  huddleUrl,
  isPersonSubtype,
  type NudgeReason,
  nudgeText,
  quickLook,
  summariseThread,
  THREAD_READ_LIMIT,
  type ThreadParent,
} from "./nudge_logic";

export type ThreadReply = {
  channel: string;
  ts: string;
  threadTs: string;
  user: string;
};

export type CheckOutcome = { reason: NudgeReason } | { error: string };

const CHANNEL_TYPES = new Set(["channel", "group"]);

export function asPersonThreadReply(event: unknown): ThreadReply | null {
  if (typeof event !== "object" || event === null) return null;
  const message = event as Record<string, unknown>;
  const { type, channel, channel_type, ts, thread_ts, user, bot_id, subtype } =
    message;
  if (type !== "message") return null;
  if (typeof channel_type !== "string" || !CHANNEL_TYPES.has(channel_type)) {
    return null;
  }
  if (typeof thread_ts !== "string" || thread_ts === ts) return null;
  if (bot_id !== undefined) return null;
  if (subtype !== undefined && typeof subtype !== "string") return null;
  if (!isPersonSubtype(subtype)) return null;
  if (typeof channel !== "string" || typeof ts !== "string") return null;
  if (typeof user !== "string" || user === "") return null;
  return { channel, ts, threadTs: thread_ts, user };
}

function parentOf(
  messages: ThreadParent[] | undefined,
  threadTs: string,
): ThreadParent | undefined {
  const [first] = messages ?? [];
  return first?.ts === threadTs ? first : undefined;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function describe(reply: ThreadReply): string {
  return `channel=${reply.channel} thread_ts=${reply.threadTs}`;
}

export async function checkAndNudge(
  reply: ThreadReply,
  teamId: string,
  { store, slack, now, log }: Deps,
): Promise<CheckOutcome> {
  const finish = (reason: NudgeReason): CheckOutcome => {
    log.info(`reason=${reason} ${describe(reply)}`);
    return { reason };
  };
  const fail = (error: string): CheckOutcome => {
    log.error(`error=${JSON.stringify(error)} ${describe(reply)}`);
    return { error };
  };

  try {
    const { channel, threadTs } = reply;
    const { settings, alreadyNudged } = await store.readThreadState(
      channel,
      threadTs,
    );
    const early = decideBeforeReading({
      enabled: settings.enabled,
      alreadyNudged,
    });
    if (early) return finish(early);

    const look = await slack.replies({ channel, ts: threadTs, limit: 1 });
    if (!look.ok) return fail(`conversations.replies failed: ${look.error}`);
    const quick = quickLook(parentOf(look.messages, threadTs), settings);
    if (quick) return finish(quick);

    const thread = await slack.replies({
      channel,
      ts: threadTs,
      limit: THREAD_READ_LIMIT,
    });
    if (!thread.ok) {
      return fail(`conversations.replies failed: ${thread.error}`);
    }
    const summary = summariseThread(thread.messages ?? []);
    const decision = decide({ ...summary, ...settings, alreadyNudged: false });
    if (!decision.nudge) return finish(decision.reason);

    const claimed = await store.claimThread(
      channel,
      threadTs,
      expiryTimestamp(now()),
    );
    if (!claimed) return finish("already_nudged");

    const posted = await slack.postMessage({
      channel,
      thread_ts: threadTs,
      text: nudgeText(summary.humanReplies, huddleUrl(teamId, channel)),
      unfurl_links: false,
      unfurl_media: false,
    });
    if (!posted.ok) {
      const postError = `chat.postMessage failed: ${posted.error}`;
      try {
        await store.releaseThread(channel, threadTs);
      } catch (error) {
        return fail(
          `${postError}, then releasing the thread failed: ${messageOf(error)}`,
        );
      }
      return fail(postError);
    }
    return finish(decision.reason);
  } catch (error) {
    return fail(messageOf(error));
  }
}
