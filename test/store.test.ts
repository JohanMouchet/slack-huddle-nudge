import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { d1Store } from "../src/store";

const store = d1Store(env.DB);
const threadTs = "1700000000.000100";

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM channel_settings"),
    env.DB.prepare("DELETE FROM nudged_threads"),
  ]);
});

describe("channel settings", () => {
  it("defaults to on with a threshold of 15 and 2 people when the channel has no row", async () => {
    expect(await store.readSettings("C1")).toEqual({
      threshold: 15,
      minPeople: 2,
      enabled: true,
    });
  });

  it("round trips and records who saved last", async () => {
    await store.saveSettings("C1", {
      threshold: 3,
      minPeople: 3,
      enabled: false,
      updatedBy: "UA",
      updatedAt: 1_700_000_000.7,
    });
    expect(await store.readSettings("C1")).toEqual({
      threshold: 3,
      minPeople: 3,
      enabled: false,
    });

    await store.saveSettings("C1", {
      threshold: 40,
      minPeople: 5,
      enabled: true,
      updatedBy: "UB",
      updatedAt: 1_700_000_100,
    });
    expect(await store.readSettings("C1")).toEqual({
      threshold: 40,
      minPeople: 5,
      enabled: true,
    });

    const rows = await env.DB.prepare("SELECT * FROM channel_settings").all();
    expect(rows.results).toEqual([
      {
        channel_id: "C1",
        threshold: 40,
        min_people: 5,
        enabled: 1,
        updated_by: "UB",
        updated_at: 1_700_000_100,
      },
    ]);
  });

  it("clamps thresholds on the way in and out", async () => {
    await store.saveSettings("C1", {
      threshold: 9999,
      minPeople: 2,
      enabled: true,
      updatedBy: "UA",
      updatedAt: 0,
    });
    expect((await store.readSettings("C1")).threshold).toBe(500);

    await env.DB.prepare(
      "UPDATE channel_settings SET threshold = 1 WHERE channel_id = 'C1'",
    ).run();
    expect((await store.readSettings("C1")).threshold).toBe(2);
  });

  it("clamps the minimum of people on the way in and out", async () => {
    await store.saveSettings("C1", {
      threshold: 3,
      minPeople: 99,
      enabled: true,
      updatedBy: "UA",
      updatedAt: 0,
    });
    expect((await store.readSettings("C1")).minPeople).toBe(20);

    await env.DB.prepare(
      "UPDATE channel_settings SET min_people = 0 WHERE channel_id = 'C1'",
    ).run();
    expect((await store.readSettings("C1")).minPeople).toBe(2);
  });

  it("reads 2 people for a row saved without the column", async () => {
    await env.DB.prepare(
      "INSERT INTO channel_settings (channel_id, threshold, enabled, updated_by, updated_at) VALUES ('C1', 3, 1, 'UA', 0)",
    ).run();
    expect((await store.readSettings("C1")).minPeople).toBe(2);
  });
});

describe("thread state", () => {
  it("reads defaults and no record for a new thread", async () => {
    expect(await store.readThreadState("C1", threadTs)).toEqual({
      settings: { threshold: 15, minPeople: 2, enabled: true },
      alreadyNudged: false,
    });
  });

  it("reads settings and the record together", async () => {
    await store.saveSettings("C1", {
      threshold: 3,
      minPeople: 3,
      enabled: false,
      updatedBy: "UA",
      updatedAt: 0,
    });
    await store.claimThread("C1", threadTs, 2_000_000_000);
    expect(await store.readThreadState("C1", threadTs)).toEqual({
      settings: { threshold: 3, minPeople: 3, enabled: false },
      alreadyNudged: true,
    });
    expect(await store.readThreadState("C2", threadTs)).toEqual({
      settings: { threshold: 15, minPeople: 2, enabled: true },
      alreadyNudged: false,
    });
  });
});

describe("claiming a thread", () => {
  it("succeeds once and fails the second time", async () => {
    expect(await store.claimThread("C1", threadTs, 2_000_000_000)).toBe(true);
    expect(await store.claimThread("C1", threadTs, 2_000_000_000)).toBe(false);
    const rows = await env.DB.prepare("SELECT * FROM nudged_threads").all();
    expect(rows.results).toEqual([
      {
        id: `C1:${threadTs}`,
        channel_id: "C1",
        thread_ts: threadTs,
        expire_ts: 2_000_000_000,
      },
    ]);
  });

  it("can claim again after a release", async () => {
    await store.claimThread("C1", threadTs, 2_000_000_000);
    await store.releaseThread("C1", threadTs);
    expect((await store.readThreadState("C1", threadTs)).alreadyNudged).toBe(
      false,
    );
    expect(await store.claimThread("C1", threadTs, 2_000_000_000)).toBe(true);
  });
});

describe("purging", () => {
  it("deletes only records whose expiry has passed", async () => {
    await store.claimThread("C1", "1.0", 999);
    await store.claimThread("C1", "2.0", 1000);
    await store.claimThread("C1", "3.0", 1001);
    expect(await store.purgeExpired(1000)).toBe(1);
    const rows = await env.DB.prepare(
      "SELECT thread_ts FROM nudged_threads ORDER BY thread_ts",
    ).all();
    expect(rows.results).toEqual([{ thread_ts: "2.0" }, { thread_ts: "3.0" }]);
  });
});
