import { describe, expect, it } from "vitest";
import {
  APP_DESCRIPTION,
  APP_NAME,
  clampMinPeople,
  clampThreshold,
  DEFAULT_MIN_PEOPLE,
  DEFAULT_SETTINGS,
  DEFAULT_THRESHOLD,
  decide,
  decideBeforeReading,
  expiryTimestamp,
  FORM_TITLE,
  huddleUrl,
  isHumanMessage,
  isValidThreshold,
  minPeopleErrorText,
  nudgedThreadId,
  nudgeText,
  offConfirmationText,
  offFallbackText,
  parseMinPeopleInput,
  parseThresholdInput,
  quickLook,
  SETUP_COMMAND_DESCRIPTION,
  setupConfirmationText,
  setupFallbackText,
  summariseThread,
  type ThreadMessage,
} from "../src/nudge_logic";

const human = (user: string): ThreadMessage => ({ user });
const bot = (user = "UBOT"): ThreadMessage => ({ user, bot_id: "B1" });
const on = { threshold: 3, minPeople: 2, enabled: true, alreadyNudged: false };

describe("names and labels", () => {
  it("APP_NAME fits Slack's 35 character limit for app names", () => {
    expect(APP_NAME.length).toBeLessThanOrEqual(35);
  });

  it("FORM_TITLE fits Slack's 24 character limit for modal titles", () => {
    expect(FORM_TITLE.length).toBeLessThanOrEqual(24);
  });

  it("descriptions fit Slack's limits", () => {
    expect(APP_DESCRIPTION.length).toBeLessThanOrEqual(140);
    expect(SETUP_COMMAND_DESCRIPTION.length).toBeLessThanOrEqual(100);
  });
});

describe("clampThreshold", () => {
  it("keeps values inside the range", () => {
    expect(clampThreshold(15)).toBe(15);
    expect(clampThreshold(2)).toBe(2);
    expect(clampThreshold(500)).toBe(500);
  });

  it("clamps and rounds", () => {
    expect(clampThreshold(1)).toBe(2);
    expect(clampThreshold(-4)).toBe(2);
    expect(clampThreshold(9999)).toBe(500);
    expect(clampThreshold(7.6)).toBe(8);
  });

  it("falls back to the default", () => {
    expect(clampThreshold(Number.NaN)).toBe(DEFAULT_THRESHOLD);
    expect(clampThreshold(undefined)).toBe(DEFAULT_THRESHOLD);
    expect(clampThreshold("12")).toBe(DEFAULT_THRESHOLD);
    expect(clampThreshold(Number.POSITIVE_INFINITY)).toBe(DEFAULT_THRESHOLD);
  });
});

describe("minimum people", () => {
  it("defaults to 2", () => {
    expect(DEFAULT_MIN_PEOPLE).toBe(2);
  });

  it("clamps to 2 to 20 and falls back to the default", () => {
    expect(clampMinPeople(2)).toBe(2);
    expect(clampMinPeople(1)).toBe(2);
    expect(clampMinPeople(0)).toBe(2);
    expect(clampMinPeople(20)).toBe(20);
    expect(clampMinPeople(99)).toBe(20);
    expect(clampMinPeople(2.6)).toBe(3);
    expect(clampMinPeople(undefined)).toBe(2);
    expect(clampMinPeople(null)).toBe(2);
  });

  it("accepts whole numbers from 2 to 20 in the form", () => {
    expect(parseMinPeopleInput("2")).toBe(2);
    expect(parseMinPeopleInput("1")).toBeNull();
    expect(parseMinPeopleInput(" 4 ")).toBe(4);
    expect(parseMinPeopleInput("20")).toBe(20);
    expect(parseMinPeopleInput("0")).toBeNull();
    expect(parseMinPeopleInput("21")).toBeNull();
    expect(parseMinPeopleInput("2.5")).toBeNull();
    expect(parseMinPeopleInput("")).toBeNull();
    expect(parseMinPeopleInput(undefined)).toBeNull();
    expect(minPeopleErrorText()).toBe("Enter a whole number from 2 to 20.");
  });
});

describe("threshold input", () => {
  it("accepts whole numbers from 2 to 500", () => {
    expect(isValidThreshold(2)).toBe(true);
    expect(isValidThreshold(500)).toBe(true);
    expect(parseThresholdInput("2")).toBe(2);
    expect(parseThresholdInput(" 15 ")).toBe(15);
    expect(parseThresholdInput("500")).toBe(500);
  });

  it("refuses values outside the range and non-integers", () => {
    expect(isValidThreshold(1)).toBe(false);
    expect(isValidThreshold(2.5)).toBe(false);
    for (const text of ["1", "501", "2.5", "-3", "", "abc", "1e2", undefined]) {
      expect(parseThresholdInput(text)).toBeNull();
    }
  });
});

describe("isHumanMessage", () => {
  it("needs a user, no bot id and a subtype people write", () => {
    expect(isHumanMessage({ user: "U1" })).toBe(true);
    expect(isHumanMessage({ user: "U1", subtype: "thread_broadcast" })).toBe(
      true,
    );
    expect(isHumanMessage({ user: "U1", bot_id: "B1" })).toBe(false);
    expect(isHumanMessage({ user: "U1", subtype: "bot_message" })).toBe(false);
    expect(isHumanMessage({ bot_id: "B1" })).toBe(false);
    expect(isHumanMessage({})).toBe(false);
    expect(isHumanMessage({ user: "U1", subtype: "file_share" })).toBe(true);
    expect(isHumanMessage({ user: "U1", subtype: "channel_join" })).toBe(false);
  });

  it("never counts Slackbot, including a deleted thread's placeholder", () => {
    expect(isHumanMessage({ user: "USLACKBOT" })).toBe(false);
    expect(isHumanMessage({ user: "USLACKBOT", subtype: "tombstone" })).toBe(
      false,
    );
    expect(
      summariseThread([
        { user: "USLACKBOT", subtype: "tombstone" },
        human("A"),
        human("A"),
      ]),
    ).toEqual({ humanReplies: 2, people: 1 });
  });
});

describe("summariseThread", () => {
  it("counts the starter and a replier as two people", () => {
    expect(
      summariseThread([human("A"), human("B"), human("B"), human("B")]),
    ).toEqual({ humanReplies: 3, people: 2 });
  });

  it("sees one person when the starter replies alone", () => {
    expect(summariseThread([human("A"), human("A"), human("A")])).toEqual({
      humanReplies: 2,
      people: 1,
    });
  });

  it("ignores bot replies", () => {
    expect(summariseThread([human("A"), bot(), human("B"), bot()])).toEqual({
      humanReplies: 1,
      people: 2,
    });
  });

  it("ignores a bot starter but counts two repliers", () => {
    expect(summariseThread([bot(), human("A"), human("B")])).toEqual({
      humanReplies: 2,
      people: 2,
    });
  });

  it("handles an empty list", () => {
    expect(summariseThread([])).toEqual({ humanReplies: 0, people: 0 });
  });
});

describe("decide", () => {
  it("stops when the thread was already nudged", () => {
    expect(
      decide({ ...on, humanReplies: 99, people: 5, alreadyNudged: true }),
    ).toEqual({ nudge: false, reason: "already_nudged" });
  });

  it("checks already_nudged before disabled", () => {
    expect(
      decide({
        ...on,
        humanReplies: 99,
        people: 5,
        enabled: false,
        alreadyNudged: true,
      }),
    ).toEqual({ nudge: false, reason: "already_nudged" });
  });

  it("stops when nudges are off in the channel", () => {
    expect(
      decide({ ...on, humanReplies: 99, people: 5, enabled: false }),
    ).toEqual({ nudge: false, reason: "disabled" });
  });

  it("checks disabled before the threshold", () => {
    expect(
      decide({ ...on, humanReplies: 0, people: 0, enabled: false }),
    ).toEqual({ nudge: false, reason: "disabled" });
  });

  it("waits below the threshold", () => {
    expect(decide({ ...on, humanReplies: 2, people: 2 })).toEqual({
      nudge: false,
      reason: "below_threshold",
    });
  });

  it("needs the channel's minimum number of people", () => {
    expect(decide({ ...on, humanReplies: 3, people: 1 })).toEqual({
      nudge: false,
      reason: "too_few_people",
    });
    expect(decide({ ...on, minPeople: 4, humanReplies: 3, people: 3 })).toEqual(
      { nudge: false, reason: "too_few_people" },
    );
    expect(decide({ ...on, minPeople: 4, humanReplies: 3, people: 4 })).toEqual(
      { nudge: true, reason: "nudged" },
    );
  });

  it("nudges at the threshold", () => {
    expect(decide({ ...on, humanReplies: 3, people: 2 })).toEqual({
      nudge: true,
      reason: "nudged",
    });
  });

  it("nudges past the threshold", () => {
    expect(decide({ ...on, humanReplies: 7, people: 2 })).toEqual({
      nudge: true,
      reason: "nudged",
    });
  });
});

describe("decideBeforeReading", () => {
  it("matches decide for the reasons that need no thread read", () => {
    expect(decideBeforeReading({ enabled: true, alreadyNudged: true })).toBe(
      "already_nudged",
    );
    expect(decideBeforeReading({ enabled: false, alreadyNudged: true })).toBe(
      "already_nudged",
    );
    expect(decideBeforeReading({ enabled: false, alreadyNudged: false })).toBe(
      "disabled",
    );
    expect(
      decideBeforeReading({ enabled: true, alreadyNudged: false }),
    ).toBeNull();
  });
});

describe("quickLook", () => {
  it("stops below the threshold using the parent's reply_count", () => {
    expect(
      quickLook({ user: "A", reply_count: 2 }, { threshold: 3, minPeople: 2 }),
    ).toBe("below_threshold");
  });

  it("goes on at or above the threshold", () => {
    expect(
      quickLook(
        {
          user: "A",
          reply_count: 3,
          reply_users_count: 2,
          reply_users: ["A", "B"],
        },
        { threshold: 3, minPeople: 2 },
      ),
    ).toBeNull();
  });

  it("stops when the parent's author is the only replier", () => {
    expect(
      quickLook(
        {
          user: "A",
          reply_count: 20,
          reply_users_count: 1,
          reply_users: ["A"],
        },
        { threshold: 3, minPeople: 2 },
      ),
    ).toBe("too_few_people");
  });

  it("goes on when the only replier is someone else", () => {
    expect(
      quickLook(
        {
          user: "A",
          reply_count: 20,
          reply_users_count: 1,
          reply_users: ["B"],
        },
        { threshold: 3, minPeople: 2 },
      ),
    ).toBeNull();
  });

  it("goes on when the fields are missing", () => {
    expect(quickLook(undefined, { threshold: 3, minPeople: 2 })).toBeNull();
    expect(quickLook({ user: "A" }, { threshold: 3, minPeople: 2 })).toBeNull();
  });

  it("goes on when the listed repliers are cut short and could include others", () => {
    expect(
      quickLook(
        { user: "A", reply_count: 20, reply_users_count: 1 },
        { threshold: 3, minPeople: 2 },
      ),
    ).toBeNull();
  });

  it("stops when there can't be enough people for the channel's minimum", () => {
    const parent = {
      user: "A",
      reply_count: 20,
      reply_users_count: 2,
      reply_users: ["A", "B"],
    };
    expect(quickLook(parent, { threshold: 3, minPeople: 3 })).toBe(
      "too_few_people",
    );
    expect(quickLook(parent, { threshold: 3, minPeople: 2 })).toBeNull();
    expect(
      quickLook(
        { ...parent, reply_users: ["B", "C"] },
        { threshold: 3, minPeople: 3 },
      ),
    ).toBeNull();
  });
});

describe("defaults", () => {
  it("a channel with no settings is on, with a threshold of 15 and 2 people", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      threshold: 15,
      minPeople: 2,
      enabled: true,
    });
  });
});

describe("string and number helpers", () => {
  it("builds ids, links and wording", () => {
    expect(nudgedThreadId("C1", "1700000000.000100")).toBe(
      "C1:1700000000.000100",
    );
    expect(huddleUrl("T1", "C1")).toBe("https://app.slack.com/huddle/T1/C1");
    expect(nudgeText(15, "https://app.slack.com/huddle/T1/C1")).toBe(
      ":headphones: This thread has reached 15 replies. It might be quicker to talk it through. <https://app.slack.com/huddle/T1/C1|Start a huddle>",
    );
    expect(setupConfirmationText({ threshold: 3, minPeople: 2 }, "U1")).toBe(
      "Huddle nudges are on in this channel. I'll suggest a huddle once a thread reaches 3 replies from 2 or more people. Set up by <@U1>.",
    );
    expect(setupFallbackText(3, "C1")).toBe(
      "I saved a threshold of 3 for <#C1>, but I'm not in that channel yet. Type /invite @Huddle Nudge there to turn me on.",
    );
    expect(offConfirmationText("U1")).toBe(
      "Huddle nudges are off in this channel. Turned off by <@U1>.",
    );
    expect(offFallbackText("C1")).toBe("I turned huddle nudges off for <#C1>.");
    expect(expiryTimestamp(1_700_000_000)).toBe(1_700_000_000 + 15_552_000);
    expect(expiryTimestamp(1_700_000_000.9)).toBe(1_700_000_000 + 15_552_000);
  });
});
