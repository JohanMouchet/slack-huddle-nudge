import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import {
  asPersonThreadReply,
  checkAndNudge,
  type ThreadReply,
} from "../src/check_and_nudge";
import type { RepliesResult } from "../src/slack_client";
import {
  fakeSlack,
  memoryLog,
  parentOnly,
  threadMessages,
  threadTs,
} from "./helpers/fake_slack";
import { recordingStore, resetDatabase } from "./helpers/recording_store";

const now = 1_700_000_000;
const teamId = "T999";
const reply: ThreadReply = {
  channel: "C123",
  ts: "1700000000.000300",
  threadTs,
  user: "UB",
};

function replies(quick: RepliesResult, full?: RepliesResult) {
  return ({ limit }: { limit: number }): RepliesResult => {
    if (limit === 1) return quick;
    if (!full) throw new Error("Unexpected full thread read");
    return full;
  };
}

function setup(responders: Parameters<typeof fakeSlack>[0] = {}) {
  const slack = fakeSlack(responders);
  const recorded = recordingStore();
  const log = memoryLog();
  const deps = {
    store: recorded.store,
    slack: slack.client,
    now: () => now,
    log,
  };
  return {
    slack,
    storeCalls: recorded.calls,
    store: recorded.inner,
    log,
    run: (event: ThreadReply = reply) => checkAndNudge(event, teamId, deps),
  };
}

async function saveSettings(threshold: number, enabled = true, minPeople = 2) {
  await recordingStore().inner.saveSettings("C123", {
    threshold,
    minPeople,
    enabled,
    updatedBy: "UA",
    updatedAt: now,
  });
}

async function nudgedRows() {
  return (await env.DB.prepare("SELECT * FROM nudged_threads").all()).results;
}

beforeEach(resetDatabase);

describe("asPersonThreadReply", () => {
  const base = {
    type: "message",
    channel: "C123",
    channel_type: "channel",
    ts: "1700000000.000300",
    thread_ts: threadTs,
    user: "UB",
  };

  it("keeps a person's reply in a public or private channel", () => {
    expect(asPersonThreadReply(base)).toEqual(reply);
    expect(asPersonThreadReply({ ...base, channel_type: "group" })).toEqual(
      reply,
    );
  });

  it("keeps replies with files and replies also sent to the channel", () => {
    expect(asPersonThreadReply({ ...base, subtype: "file_share" })).toEqual(
      reply,
    );
    expect(
      asPersonThreadReply({ ...base, subtype: "thread_broadcast" }),
    ).toEqual(reply);
  });

  it("drops top-level messages and thread parents", () => {
    const { thread_ts: _, ...topLevel } = base;
    expect(asPersonThreadReply(topLevel)).toBeNull();
    expect(asPersonThreadReply({ ...base, ts: threadTs })).toBeNull();
  });

  it("drops edits, deletions and other subtypes", () => {
    for (const subtype of [
      "message_changed",
      "message_deleted",
      "message_replied",
      "channel_join",
      "bot_message",
    ]) {
      expect(asPersonThreadReply({ ...base, subtype })).toBeNull();
    }
  });

  it("drops anything posted by a bot or app", () => {
    expect(asPersonThreadReply({ ...base, bot_id: "B1" })).toBeNull();
    expect(
      asPersonThreadReply({ ...base, subtype: "bot_message", user: undefined }),
    ).toBeNull();
  });

  it("drops direct messages and group direct messages", () => {
    expect(asPersonThreadReply({ ...base, channel_type: "im" })).toBeNull();
    expect(asPersonThreadReply({ ...base, channel_type: "mpim" })).toBeNull();
    expect(
      asPersonThreadReply({ ...base, channel_type: undefined }),
    ).toBeNull();
  });

  it("drops other events and malformed payloads", () => {
    expect(asPersonThreadReply({ ...base, type: "app_mention" })).toBeNull();
    expect(asPersonThreadReply({ ...base, user: undefined })).toBeNull();
    expect(asPersonThreadReply({ ...base, channel: undefined })).toBeNull();
    expect(asPersonThreadReply(null)).toBeNull();
    expect(asPersonThreadReply("message")).toBeNull();
  });
});

describe("checkAndNudge stops before reading the thread", () => {
  it("stops when the thread was already nudged", async () => {
    await recordingStore().inner.claimThread("C123", threadTs, now + 100);
    const { run, slack, storeCalls, log } = setup();
    expect(await run()).toEqual({ reason: "already_nudged" });
    expect(storeCalls).toEqual(["readThreadState"]);
    expect(slack.calls).toEqual([]);
    expect(log.lines).toEqual([
      `info reason=already_nudged channel=C123 thread_ts=${threadTs}`,
    ]);
  });

  it("stops when nudges are off in the channel", async () => {
    await saveSettings(3, false);
    const { run, slack, storeCalls } = setup();
    expect(await run()).toEqual({ reason: "disabled" });
    expect(storeCalls).toEqual(["readThreadState"]);
    expect(slack.calls).toEqual([]);
  });
});

describe("checkAndNudge quick look", () => {
  it("uses the default threshold of 15 when the channel has no settings", async () => {
    const { run, slack, storeCalls } = setup({
      replies: replies({ ok: true, messages: parentOnly("UA", 14, ["UB"]) }),
    });
    expect(await run()).toEqual({ reason: "below_threshold" });
    expect(storeCalls).toEqual(["readThreadState"]);
    expect(slack.calls).toEqual([
      {
        method: "replies",
        args: { channel: "C123", ts: threadTs, limit: 1 },
      },
    ]);
  });

  it("stops below the channel's threshold without a full read", async () => {
    await saveSettings(3);
    const { run, slack } = setup({
      replies: replies({ ok: true, messages: parentOnly("UA", 2, ["UB"]) }),
    });
    expect(await run()).toEqual({ reason: "below_threshold" });
    expect(slack.methods()).toEqual(["replies"]);
  });

  it("stops when only the thread's author has replied, without a full read", async () => {
    await saveSettings(3);
    const { run, slack, storeCalls } = setup({
      replies: replies({ ok: true, messages: parentOnly("UA", 40, ["UA"]) }),
    });
    expect(await run({ ...reply, user: "UA" })).toEqual({
      reason: "too_few_people",
    });
    expect(slack.methods()).toEqual(["replies"]);
    expect(storeCalls).toEqual(["readThreadState"]);
  });

  it("reads the full thread when the quick look fields are missing", async () => {
    await saveSettings(3);
    const { run, slack } = setup({
      replies: replies(
        { ok: true, messages: [{ ts: threadTs, user: "UA" }] },
        { ok: true, messages: threadMessages("UA", "UB", "UA") },
      ),
    });
    expect(await run()).toEqual({ reason: "below_threshold" });
    expect(slack.methods()).toEqual(["replies", "replies"]);
  });

  it("reads the full thread when the first message is not the parent", async () => {
    await saveSettings(3);
    const { run, slack } = setup({
      replies: replies(
        { ok: true, messages: [{ ts: "1.0", user: "UA", reply_count: 0 }] },
        { ok: true, messages: threadMessages("UA", "UB", "UA") },
      ),
    });
    expect(await run()).toEqual({ reason: "below_threshold" });
    expect(slack.methods()).toEqual(["replies", "replies"]);
  });
});

describe("checkAndNudge full read", () => {
  it("stops below the threshold when bots pushed reply_count past it", async () => {
    await saveSettings(3);
    const { run, slack, storeCalls } = setup({
      replies: replies(
        { ok: true, messages: parentOnly("UA", 3, ["UB", "UBOT"]) },
        {
          ok: true,
          messages: [
            ...threadMessages("UA", "UB", "UB"),
            { ts: "1700000000.000400", user: "UBOT", bot_id: "B1" },
          ],
        },
      ),
    });
    expect(await run()).toEqual({ reason: "below_threshold" });
    expect(slack.calls.at(-1)).toEqual({
      method: "replies",
      args: { channel: "C123", ts: threadTs, limit: 1000 },
    });
    expect(storeCalls).toEqual(["readThreadState"]);
  });

  it("does not nudge when only one person is talking", async () => {
    await saveSettings(3);
    const { run, slack, storeCalls } = setup({
      replies: replies(
        { ok: true, messages: parentOnly("UA", 4, ["UA", "UBOT"]) },
        { ok: true, messages: threadMessages("UA", "UA", "UA", "UA") },
      ),
    });
    expect(await run({ ...reply, user: "UA" })).toEqual({
      reason: "too_few_people",
    });
    expect(slack.methods()).toEqual(["replies", "replies"]);
    expect(storeCalls).toEqual(["readThreadState"]);
    expect(await nudgedRows()).toEqual([]);
  });
});

describe("checkAndNudge nudges", () => {
  const qualifying = () =>
    replies(
      { ok: true, messages: parentOnly("UA", 3, ["UA", "UB"]) },
      { ok: true, messages: threadMessages("UA", "UB", "UA", "UB") },
    );

  it("posts once the threshold is met with two people", async () => {
    await saveSettings(3);
    const { run, slack, storeCalls, log } = setup({ replies: qualifying() });
    expect(await run()).toEqual({ reason: "nudged" });
    expect(storeCalls).toEqual(["readThreadState", "claimThread"]);
    expect(slack.methods()).toEqual(["replies", "replies", "postMessage"]);
    expect(slack.posts()).toEqual([
      {
        channel: "C123",
        thread_ts: threadTs,
        text: ":headphones: This thread has reached 3 replies. It might be quicker to talk it through. <https://app.slack.com/huddle/T999/C123|Start a huddle>",
        unfurl_links: false,
        unfurl_media: false,
      },
    ]);
    expect(await nudgedRows()).toEqual([
      {
        id: `C123:${threadTs}`,
        channel_id: "C123",
        thread_ts: threadTs,
        expire_ts: now + 180 * 24 * 60 * 60,
      },
    ]);
    expect(log.lines).toEqual([
      `info reason=nudged channel=C123 thread_ts=${threadTs}`,
    ]);
  });

  it("waits for more people when the channel's minimum is 3", async () => {
    await saveSettings(3, true, 3);
    const { run, slack } = setup({ replies: qualifying() });
    expect(await run()).toEqual({ reason: "too_few_people" });
    expect(slack.methods()).toEqual(["replies"]);
  });

  it("states the real count for a thread already past the threshold", async () => {
    await saveSettings(3);
    const { run, slack } = setup({
      replies: replies(
        { ok: true, messages: parentOnly("UA", 5, ["UA", "UB"]) },
        {
          ok: true,
          messages: threadMessages("UA", "UB", "UA", "UB", "UA", "UB"),
        },
      ),
    });
    expect(await run()).toEqual({ reason: "nudged" });
    expect(slack.posts()[0]?.text).toContain("reached 5 replies");
  });

  it("stops at the D1 read on every reply after the nudge", async () => {
    await saveSettings(3);
    const first = setup({ replies: qualifying() });
    expect(await first.run()).toEqual({ reason: "nudged" });

    const next = setup();
    expect(await next.run()).toEqual({ reason: "already_nudged" });
    expect(next.storeCalls).toEqual(["readThreadState"]);
    expect(next.slack.calls).toEqual([]);
  });

  it("stops as already_nudged when another request claimed the thread first", async () => {
    const inner = recordingStore().inner;
    await inner.claimThread("C123", threadTs, now + 100);
    const slack = fakeSlack({ replies: qualifying() });
    const staleRead = {
      ...inner,
      readThreadState: async () => ({
        settings: { threshold: 3, minPeople: 2, enabled: true },
        alreadyNudged: false,
      }),
    };
    const outcome = await checkAndNudge(reply, teamId, {
      store: staleRead,
      slack: slack.client,
      now: () => now,
      log: memoryLog(),
    });
    expect(outcome).toEqual({ reason: "already_nudged" });
    expect(slack.methods()).toEqual(["replies", "replies"]);
    expect(await nudgedRows()).toHaveLength(1);
  });

  it("removes the claim when posting fails so a later reply can try again", async () => {
    await saveSettings(3);
    const failing = setup({
      replies: qualifying(),
      postMessage: () => ({ ok: false, error: "not_in_channel" }),
    });
    const outcome = await failing.run();
    expect(outcome).toEqual({
      error: "chat.postMessage failed: not_in_channel",
    });
    expect(failing.storeCalls).toEqual([
      "readThreadState",
      "claimThread",
      "releaseThread",
    ]);
    expect(await nudgedRows()).toEqual([]);
    expect(failing.log.lines).toEqual([
      `error error="chat.postMessage failed: not_in_channel" channel=C123 thread_ts=${threadTs}`,
    ]);

    const retry = setup({ replies: qualifying() });
    expect(await retry.run()).toEqual({ reason: "nudged" });
  });

  it("logs both errors when posting fails and the claim can't be removed", async () => {
    await saveSettings(3);
    const inner = recordingStore().inner;
    const slack = fakeSlack({
      replies: qualifying(),
      postMessage: () => ({ ok: false, error: "not_in_channel" }),
    });
    const log = memoryLog();
    const outcome = await checkAndNudge(reply, teamId, {
      store: {
        ...inner,
        releaseThread: () => Promise.reject(new Error("D1_ERROR: boom")),
      },
      slack: slack.client,
      now: () => now,
      log,
    });
    const error =
      "chat.postMessage failed: not_in_channel, then releasing the thread failed: D1_ERROR: boom";
    expect(outcome).toEqual({ error });
    expect(log.lines).toEqual([
      `error error=${JSON.stringify(error)} channel=C123 thread_ts=${threadTs}`,
    ]);
  });
});

describe("checkAndNudge failures", () => {
  it("logs and stops without retrying when the quick look fails", async () => {
    const { run, slack, storeCalls, log } = setup({
      replies: () => ({ ok: false, error: "ratelimited" }),
    });
    expect(await run()).toEqual({
      error: "conversations.replies failed: ratelimited",
    });
    expect(slack.methods()).toEqual(["replies"]);
    expect(storeCalls).toEqual(["readThreadState"]);
    expect(log.lines).toHaveLength(1);
  });

  it("writes nothing when the full thread cannot be read", async () => {
    await saveSettings(3);
    const { run, slack, storeCalls } = setup({
      replies: replies(
        { ok: true, messages: parentOnly("UA", 3, ["UA", "UB"]) },
        { ok: false, error: "ratelimited" },
      ),
    });
    expect(await run()).toEqual({
      error: "conversations.replies failed: ratelimited",
    });
    expect(slack.methods()).toEqual(["replies", "replies"]);
    expect(storeCalls).toEqual(["readThreadState"]);
    expect(await nudgedRows()).toEqual([]);
  });

  it("logs a D1 failure", async () => {
    const slack = fakeSlack();
    const log = memoryLog();
    const brokenStore = {
      ...recordingStore().inner,
      readThreadState: () => Promise.reject(new Error("D1_ERROR: boom")),
    };
    const outcome = await checkAndNudge(reply, teamId, {
      store: brokenStore,
      slack: slack.client,
      now: () => now,
      log,
    });
    expect(outcome).toEqual({ error: "D1_ERROR: boom" });
    expect(slack.calls).toEqual([]);
    expect(log.lines).toEqual([
      `error error="D1_ERROR: boom" channel=C123 thread_ts=${threadTs}`,
    ]);
  });
});
