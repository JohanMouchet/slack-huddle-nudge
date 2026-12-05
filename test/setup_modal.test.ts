import { beforeEach, describe, expect, it } from "vitest";
import {
  buildSetupModal,
  channelFromCommand,
  openSetupModal,
  readSetupSubmission,
  SETUP_VIEW_CALLBACK_ID,
  type SubmittedView,
} from "../src/setup_modal";
import { fakeSlack, memoryLog } from "./helpers/fake_slack";
import { recordingStore, resetDatabase } from "./helpers/recording_store";

function submitted(
  channel: string | null,
  threshold: string | null,
  enabled: string | null,
  minPeople: string | null = "2",
): SubmittedView {
  return {
    state: {
      values: {
        channel: { value: { selected_conversation: channel } },
        threshold: { value: { value: threshold } },
        min_people: { value: { value: minPeople } },
        enabled: {
          value: { selected_option: enabled ? { value: enabled } : null },
        },
      },
    },
  };
}

type Block = {
  block_id: string;
  label: { text: string };
  element: Record<string, unknown>;
};

function blocks(view: ReturnType<typeof buildSetupModal>) {
  return view.blocks as unknown as Block[];
}

beforeEach(resetDatabase);

describe("channelFromCommand", () => {
  it("uses public and private channels", () => {
    expect(channelFromCommand("C123", "general")).toBe("C123");
    expect(channelFromCommand("G123", "privategroup")).toBe("G123");
  });

  it("leaves the channel empty for direct messages and group direct messages", () => {
    expect(channelFromCommand("D123", "directmessage")).toBeNull();
    expect(channelFromCommand("C123", "directmessage")).toBeNull();
    expect(channelFromCommand("G123", "mpdm-a--b-1")).toBeNull();
    expect(channelFromCommand(undefined, undefined)).toBeNull();
  });
});

describe("buildSetupModal", () => {
  it("builds the form with the channel and its settings", () => {
    const view = buildSetupModal("C123", {
      threshold: 3,
      minPeople: 4,
      enabled: false,
    });
    expect(view.callback_id).toBe(SETUP_VIEW_CALLBACK_ID);
    expect(view.title).toEqual({
      type: "plain_text",
      text: "Huddle Nudges",
    });
    expect(view.submit).toEqual({ type: "plain_text", text: "Save" });
    const [channel, threshold, minPeople, enabled] = blocks(view);
    expect(channel?.label.text).toBe("Channel");
    expect(channel?.element).toMatchObject({
      type: "conversations_select",
      filter: { include: ["public", "private"], exclude_bot_users: true },
      initial_conversation: "C123",
    });
    expect(threshold?.label.text).toBe("Replies before I suggest a huddle");
    expect(threshold?.element).toMatchObject({
      type: "number_input",
      is_decimal_allowed: false,
      min_value: "2",
      max_value: "500",
      initial_value: "3",
    });
    expect(minPeople?.block_id).toBe("min_people");
    expect(minPeople?.label.text).toBe("Minimum people in the thread");
    expect(minPeople?.element).toMatchObject({
      type: "number_input",
      is_decimal_allowed: false,
      min_value: "2",
      max_value: "20",
      initial_value: "4",
    });
    expect(enabled?.element).toMatchObject({
      type: "radio_buttons",
      initial_option: { value: "off" },
    });
  });

  it("leaves the channel empty and required when none is given", () => {
    const view = buildSetupModal(null, {
      threshold: 15,
      minPeople: 2,
      enabled: true,
    });
    const [channel, threshold, minPeople, enabled] = blocks(view);
    expect(channel?.element).not.toHaveProperty("initial_conversation");
    expect(channel).not.toHaveProperty("optional");
    expect(threshold?.element).toMatchObject({ initial_value: "15" });
    expect(minPeople?.element).toMatchObject({ initial_value: "2" });
    expect(enabled?.element).toMatchObject({ initial_option: { value: "on" } });
  });
});

describe("readSetupSubmission", () => {
  it("reads a valid submission", () => {
    expect(readSetupSubmission(submitted("C123", "3", "on"))).toEqual({
      ok: true,
      submission: {
        channelId: "C123",
        threshold: 3,
        minPeople: 2,
        enabled: true,
      },
    });
    expect(readSetupSubmission(submitted("C123", "500", "off", "20"))).toEqual({
      ok: true,
      submission: {
        channelId: "C123",
        threshold: 500,
        minPeople: 20,
        enabled: false,
      },
    });
  });

  it("refuses thresholds outside 2 to 500 and non-integers", () => {
    for (const threshold of ["1", "501", "2.5", "", null]) {
      expect(readSetupSubmission(submitted("C123", threshold, "on"))).toEqual({
        ok: false,
        errors: { threshold: "Enter a whole number from 2 to 500." },
      });
    }
  });

  it("refuses a minimum of people outside 2 to 20 and non-integers", () => {
    for (const minPeople of ["0", "1", "21", "2.5", "", null]) {
      expect(
        readSetupSubmission(submitted("C123", "3", "on", minPeople)),
      ).toEqual({
        ok: false,
        errors: { min_people: "Enter a whole number from 2 to 20." },
      });
    }
  });

  it("requires a channel and an on or off choice", () => {
    expect(readSetupSubmission(submitted(null, "3", null))).toEqual({
      ok: false,
      errors: { channel: "Pick a channel.", enabled: "Pick on or off." },
    });
  });
});

describe("openSetupModal", () => {
  it("opens with the channel's saved settings", async () => {
    const recorded = recordingStore();
    await recorded.inner.saveSettings("C123", {
      threshold: 3,
      minPeople: 4,
      enabled: false,
      updatedBy: "UA",
      updatedAt: 0,
    });
    const slack = fakeSlack();
    const opened = await openSetupModal(
      { triggerId: "trigger-1", channelId: "C123", channelName: "general" },
      { store: recorded.store, slack: slack.client, log: memoryLog() },
    );
    expect(opened).toBe(true);
    expect(recorded.calls).toEqual(["readSettings"]);
    expect(slack.calls).toEqual([
      {
        method: "openView",
        args: {
          trigger_id: "trigger-1",
          view: buildSetupModal("C123", {
            threshold: 3,
            minPeople: 4,
            enabled: false,
          }),
        },
      },
    ]);
  });

  it("opens with 15 and on for a channel with no settings", async () => {
    const slack = fakeSlack();
    await openSetupModal(
      { triggerId: "trigger-1", channelId: "C123", channelName: "general" },
      { store: recordingStore().store, slack: slack.client, log: memoryLog() },
    );
    const [call] = slack.calls;
    expect(call?.args).toMatchObject({
      view: buildSetupModal("C123", {
        threshold: 15,
        minPeople: 2,
        enabled: true,
      }),
    });
  });

  it("opens with an empty channel from a direct message without reading D1", async () => {
    const recorded = recordingStore();
    const slack = fakeSlack();
    await openSetupModal(
      {
        triggerId: "trigger-1",
        channelId: "D123",
        channelName: "directmessage",
      },
      { store: recorded.store, slack: slack.client, log: memoryLog() },
    );
    expect(recorded.calls).toEqual([]);
    expect(slack.calls[0]?.args).toMatchObject({
      view: buildSetupModal(null, {
        threshold: 15,
        minPeople: 2,
        enabled: true,
      }),
    });
  });

  it("logs when the form can't be opened", async () => {
    const log = memoryLog();
    const opened = await openSetupModal(
      { triggerId: "expired", channelId: "D123", channelName: "directmessage" },
      {
        store: recordingStore().store,
        slack: fakeSlack({
          openView: () => ({ ok: false, error: "expired_trigger_id" }),
        }).client,
        log,
      },
    );
    expect(opened).toBe(false);
    expect(log.lines).toEqual([
      'error error="views.open failed: expired_trigger_id"',
    ]);
  });
});
