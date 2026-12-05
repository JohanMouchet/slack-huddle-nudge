import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { saveChannelSettings } from "../src/save_channel_settings";
import type { PostMessageArgs } from "../src/slack_client";
import { fakeSlack, memoryLog } from "./helpers/fake_slack";
import { recordingStore, resetDatabase } from "./helpers/recording_store";

const now = 1_700_000_000;
const on = {
  channelId: "C123",
  threshold: 3,
  minPeople: 2,
  enabled: true,
  userId: "UA",
};
const off = { ...on, enabled: false };

const channelPostFails = ({ channel }: PostMessageArgs) =>
  channel === "C123" ? { ok: false, error: "not_in_channel" } : { ok: true };

function setup(responders: Parameters<typeof fakeSlack>[0] = {}) {
  const slack = fakeSlack(responders);
  const recorded = recordingStore();
  const log = memoryLog();
  return {
    slack,
    storeCalls: recorded.calls,
    log,
    deps: { store: recorded.store, slack: slack.client, now: () => now, log },
  };
}

async function savedRows() {
  return (await env.DB.prepare("SELECT * FROM channel_settings").all()).results;
}

beforeEach(resetDatabase);

describe("saving with nudges on", () => {
  it("joins, saves and confirms in the channel", async () => {
    const { slack, storeCalls, deps } = setup();
    expect(await saveChannelSettings(on, deps)).toEqual({
      saved: true,
      joined: true,
      confirmedIn: "channel",
    });
    expect(slack.methods()).toEqual(["join", "postMessage"]);
    expect(slack.calls[0]).toEqual({
      method: "join",
      args: { channel: "C123" },
    });
    expect(storeCalls).toEqual(["saveSettings"]);
    expect(slack.posts()).toEqual([
      {
        channel: "C123",
        text: "Huddle nudges are on in this channel. I'll suggest a huddle once a thread reaches 3 replies from 2 or more people. Set up by <@UA>.",
      },
    ]);
    expect(await savedRows()).toEqual([
      {
        channel_id: "C123",
        threshold: 3,
        min_people: 2,
        enabled: 1,
        updated_by: "UA",
        updated_at: now,
      },
    ]);
  });

  it("saves whatever the join result and confirms when already in the channel", async () => {
    const { deps } = setup({
      join: () => ({
        ok: false,
        error: "method_not_supported_for_channel_type",
      }),
    });
    expect(await saveChannelSettings(on, deps)).toEqual({
      saved: true,
      joined: false,
      confirmedIn: "channel",
    });
    expect(await savedRows()).toHaveLength(1);
  });

  it("sends the on fallback as a direct message when it can't post in the channel", async () => {
    const { slack, deps } = setup({
      join: () => ({
        ok: false,
        error: "method_not_supported_for_channel_type",
      }),
      postMessage: channelPostFails,
    });
    expect(await saveChannelSettings(on, deps)).toEqual({
      saved: true,
      joined: false,
      confirmedIn: "direct_message",
    });
    expect(slack.posts()[1]).toEqual({
      channel: "UA",
      text: "I saved a threshold of 3 for <#C123>, but I'm not in that channel yet. Type /invite @Huddle Nudge there to turn me on.",
    });
    expect(await savedRows()).toHaveLength(1);
  });

  it("logs an error when neither message can be sent, keeping the settings", async () => {
    const { log, deps } = setup({
      join: () => ({ ok: false, error: "channel_not_found" }),
      postMessage: () => ({ ok: false, error: "channel_not_found" }),
    });
    expect(await saveChannelSettings(on, deps)).toEqual({
      saved: true,
      joined: false,
      confirmedIn: "nobody",
    });
    expect(log.lines).toEqual([
      'error error="saved but could not tell anyone: channel_not_found, then channel_not_found" channel=C123 threshold=3 min_people=2 enabled=true',
    ]);
    expect(await savedRows()).toHaveLength(1);
  });

  it("clamps the threshold before saving", async () => {
    for (const [given, stored] of [
      [1, 2],
      [9999, 500],
    ] as const) {
      const { deps } = setup();
      await saveChannelSettings({ ...on, threshold: given }, deps);
      expect((await savedRows())[0]).toMatchObject({ threshold: stored });
    }
  });

  it("clamps the minimum of people before saving", async () => {
    for (const [given, stored] of [
      [1, 2],
      [99, 20],
    ] as const) {
      const { deps } = setup();
      await saveChannelSettings({ ...on, minPeople: given }, deps);
      expect((await savedRows())[0]).toMatchObject({ min_people: stored });
    }
  });

  it("names the person on every save and keeps the last one", async () => {
    const first = setup();
    await saveChannelSettings(on, first.deps);
    const second = setup();
    await saveChannelSettings(
      { ...on, threshold: 40, userId: "UB" },
      second.deps,
    );
    expect(second.slack.posts()[0]?.text).toContain("reaches 40 replies");
    expect(second.slack.posts()[0]?.text).toContain("<@UB>");
    expect(await savedRows()).toEqual([
      expect.objectContaining({ threshold: 40, updated_by: "UB" }),
    ]);
  });
});

describe("saving with nudges off", () => {
  it("doesn't join, saves and posts the off confirmation", async () => {
    const { slack, deps } = setup();
    expect(await saveChannelSettings(off, deps)).toEqual({
      saved: true,
      joined: false,
      confirmedIn: "channel",
    });
    expect(slack.methods()).toEqual(["postMessage"]);
    expect(slack.posts()).toEqual([
      {
        channel: "C123",
        text: "Huddle nudges are off in this channel. Turned off by <@UA>.",
      },
    ]);
    expect(await savedRows()).toEqual([
      expect.objectContaining({ enabled: 0, threshold: 3, updated_by: "UA" }),
    ]);
  });

  it("sends the off fallback as a direct message when it can't post in the channel", async () => {
    const { slack, deps } = setup({ postMessage: channelPostFails });
    expect(await saveChannelSettings(off, deps)).toEqual({
      saved: true,
      joined: false,
      confirmedIn: "direct_message",
    });
    expect(slack.methods()).toEqual(["postMessage", "postMessage"]);
    expect(slack.posts()[1]).toEqual({
      channel: "UA",
      text: "I turned huddle nudges off for <#C123>.",
    });
  });
});

describe("saving fails", () => {
  it("reports a D1 failure and posts nothing", async () => {
    const slack = fakeSlack();
    const log = memoryLog();
    const outcome = await saveChannelSettings(on, {
      store: {
        ...recordingStore().inner,
        saveSettings: () => Promise.reject(new Error("D1_ERROR: boom")),
      },
      slack: slack.client,
      now: () => now,
      log,
    });
    expect(outcome).toEqual({ saved: false, error: "D1_ERROR: boom" });
    expect(slack.methods()).toEqual(["join"]);
    expect(log.lines).toEqual([
      'error error="D1_ERROR: boom" channel=C123 threshold=3 min_people=2 enabled=true',
    ]);
  });
});
