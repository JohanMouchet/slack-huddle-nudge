import { afterEach, describe, expect, it, vi } from "vitest";
import { createSlackClient, settle } from "../src/slack_client";

afterEach(() => {
  vi.restoreAllMocks();
});

function slackResponds(body: Record<string, unknown>, status = 200) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(
      async () => new Response(JSON.stringify(body), { status }),
    );
}

describe("settle", () => {
  it("passes successful responses through", async () => {
    expect(await settle(async () => ({ ok: true, ts: "1.0" }))).toEqual({
      ok: true,
      ts: "1.0",
    });
  });

  it("turns Slack errors and thrown errors into results", async () => {
    expect(
      await settle(async () => ({ ok: false, error: "not_in_channel" })),
    ).toEqual({ ok: false, error: "not_in_channel" });
    expect(await settle(async () => ({ ok: false }))).toEqual({
      ok: false,
      error: "unknown_error",
    });
    expect(
      await settle(() => Promise.reject(new Error("network down"))),
    ).toEqual({ ok: false, error: "network down" });
  });
});

describe("createSlackClient", () => {
  it("calls conversations.replies with the bot token", async () => {
    const fetch = slackResponds({
      ok: true,
      messages: [{ ts: "1.0", user: "UA" }],
    });
    const slack = createSlackClient("xoxb-test-token");
    expect(
      await slack.replies({ channel: "C1", ts: "1.0", limit: 1 }),
    ).toMatchObject({ ok: true, messages: [{ ts: "1.0", user: "UA" }] });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [input, init] = fetch.mock.calls[0] ?? [];
    const request = new Request(input as RequestInfo, init);
    expect(request.url).toBe("https://slack.com/api/conversations.replies");
    expect(request.headers.get("authorization")).toBe("Bearer xoxb-test-token");
  });

  it("returns Slack errors instead of throwing", async () => {
    slackResponds({ ok: false, error: "not_in_channel" });
    const slack = createSlackClient("xoxb-test-token");
    expect(
      await slack.postMessage({ channel: "C1", text: "hi" }),
    ).toMatchObject({ ok: false, error: "not_in_channel" });
  });

  it("does not retry when rate limited", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: false, error: "ratelimited" }), {
          status: 429,
          headers: { "retry-after": "1" },
        }),
    );
    const slack = createSlackClient("xoxb-test-token");
    const result = await slack.replies({ channel: "C1", ts: "1.0", limit: 1 });
    expect(result.ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
