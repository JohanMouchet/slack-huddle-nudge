import {
  createExecutionContext,
  createScheduledController,
  waitOnExecutionContext,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { d1Store } from "../src/store";
import { parentOnly, threadMessages, threadTs } from "./helpers/fake_slack";
import { resetDatabase } from "./helpers/recording_store";

type SlackRequest = { method: string; params: Record<string, unknown> };

const store = d1Store(env.DB);
let slackRequests: SlackRequest[] = [];
let slackResponses: Record<
  string,
  (params: Record<string, unknown>) => unknown
>;

async function readParams(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (request.headers.get("content-type")?.includes("json")) {
    return JSON.parse(text);
  }
  return Object.fromEntries(new URLSearchParams(text));
}

beforeEach(async () => {
  await resetDatabase();
  slackRequests = [];
  slackResponses = {};
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input as RequestInfo, init);
    const method = new URL(request.url).pathname.replace("/api/", "");
    const params = await readParams(request);
    slackRequests.push({ method, params });
    const respond = slackResponses[method];
    if (!respond) throw new Error(`Unexpected Slack call: ${method}`);
    return new Response(JSON.stringify(respond(params)), {
      headers: { "content-type": "application/json" },
    });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function sign(body: string, timestamp: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`v0:${timestamp}:${body}`),
  );
  const hex = [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `v0=${hex}`;
}

async function send(
  body: string,
  {
    contentType = "application/json",
    path = "/slack/events",
    secret = env.SLACK_SIGNING_SECRET,
    headers = {},
    workerEnv = env,
  }: {
    contentType?: string;
    path?: string;
    secret?: string;
    headers?: Record<string, string>;
    workerEnv?: Env;
  } = {},
) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const request: Parameters<typeof worker.fetch>[0] = new Request(
    `https://worker.test${path}`,
    {
      method: "POST",
      headers: {
        "content-type": contentType,
        "x-slack-request-timestamp": timestamp,
        "x-slack-signature": await sign(body, timestamp, secret),
        ...headers,
      },
      body,
    },
  );
  const ctx = createExecutionContext();
  const response = await worker.fetch(request, workerEnv, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

function eventCallback(event: Record<string, unknown>) {
  return JSON.stringify({
    type: "event_callback",
    team_id: "T999",
    api_app_id: "A1",
    event_id: "Ev1",
    event_time: 1_700_000_000,
    event,
  });
}

const threadReply = {
  type: "message",
  channel: "C123",
  channel_type: "channel",
  user: "UB",
  text: "synthetic",
  ts: "1700000000.000300",
  thread_ts: threadTs,
};

function form(fields: Record<string, string>) {
  return new URLSearchParams(fields).toString();
}

async function settingsRows() {
  return (await env.DB.prepare("SELECT * FROM channel_settings").all()).results;
}

describe("requests from Slack", () => {
  it("answers the Request URL challenge", async () => {
    const response = await send(
      JSON.stringify({ type: "url_verification", challenge: "abc123" }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("abc123");
  });

  it("refuses a request with a bad signature", async () => {
    const response = await send(eventCallback(threadReply), {
      secret: "wrong-secret",
    });
    expect(response.status).toBe(401);
    expect(slackRequests).toEqual([]);
  });

  it("still checks signatures when an app-level token is set by mistake", async () => {
    const response = await send(eventCallback(threadReply), {
      secret: "wrong-secret",
      workerEnv: { ...env, SLACK_APP_TOKEN: "xapp-test-token" } as Env,
    });
    expect(response.status).toBe(401);
    expect(slackRequests).toEqual([]);
  });

  it("serves only /slack/events", async () => {
    const response = await send(
      JSON.stringify({ type: "url_verification", challenge: "abc123" }),
      { path: "/" },
    );
    expect(response.status).toBe(404);
  });
});

describe("events dropped before any D1 or Slack call", () => {
  it.each([
    ["a top-level message", { ...threadReply, thread_ts: undefined }],
    ["a bot reply", { ...threadReply, bot_id: "B1" }],
    ["an edit", { ...threadReply, subtype: "message_changed" }],
    ["a deletion", { ...threadReply, subtype: "message_deleted" }],
    ["a direct message", { ...threadReply, channel_type: "im" }],
  ])("drops %s", async (_, event) => {
    const prepare = vi.spyOn(env.DB, "prepare");
    const batch = vi.spyOn(env.DB, "batch");
    const response = await send(eventCallback(event));
    expect(response.status).toBe(200);
    expect(slackRequests).toEqual([]);
    expect(prepare).not.toHaveBeenCalled();
    expect(batch).not.toHaveBeenCalled();
  });

  it("acknowledges a retry and does nothing else", async () => {
    const prepare = vi.spyOn(env.DB, "prepare");
    const response = await send(eventCallback(threadReply), {
      headers: {
        "x-slack-retry-num": "1",
        "x-slack-retry-reason": "http_timeout",
      },
    });
    expect(response.status).toBe(200);
    expect(slackRequests).toEqual([]);
    expect(prepare).not.toHaveBeenCalled();
  });
});

describe("thread replies", () => {
  it("stops at the D1 read in a channel that is off", async () => {
    await store.saveSettings("C123", {
      threshold: 3,
      minPeople: 2,
      enabled: false,
      updatedBy: "UA",
      updatedAt: 0,
    });
    const batch = vi.spyOn(env.DB, "batch");
    const response = await send(eventCallback(threadReply));
    expect(response.status).toBe(200);
    expect(batch).toHaveBeenCalledTimes(1);
    expect(slackRequests).toEqual([]);
  });

  it("nudges a qualifying thread with the team id from the payload", async () => {
    await store.saveSettings("C123", {
      threshold: 3,
      minPeople: 2,
      enabled: true,
      updatedBy: "UA",
      updatedAt: 0,
    });
    slackResponses["conversations.replies"] = (params) => ({
      ok: true,
      messages:
        Number(params.limit) === 1
          ? parentOnly("UA", 3, ["UA", "UB"])
          : threadMessages("UA", "UB", "UA", "UB"),
    });
    slackResponses["chat.postMessage"] = () => ({ ok: true });

    const response = await send(eventCallback(threadReply));
    expect(response.status).toBe(200);
    expect(slackRequests.map((request) => request.method)).toEqual([
      "conversations.replies",
      "conversations.replies",
      "chat.postMessage",
    ]);
    expect(slackRequests[2]?.params).toMatchObject({
      channel: "C123",
      thread_ts: threadTs,
      text: expect.stringContaining("https://app.slack.com/huddle/T999/C123"),
    });
    expect((await store.readThreadState("C123", threadTs)).alreadyNudged).toBe(
      true,
    );
  });
});

describe("setup", () => {
  it("opens the form from the slash command", async () => {
    slackResponses["views.open"] = () => ({ ok: true });
    const response = await send(
      form({
        command: "/huddle-nudge",
        text: "",
        team_id: "T999",
        channel_id: "C123",
        channel_name: "general",
        user_id: "UA",
        trigger_id: "trigger-1",
        response_url: "https://hooks.slack.com/commands/T999/1/abc",
        api_app_id: "A1",
      }),
      { contentType: "application/x-www-form-urlencoded" },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
    expect(slackRequests.map((request) => request.method)).toEqual([
      "views.open",
    ]);
    const view = slackRequests[0]?.params.view;
    const parsed = typeof view === "string" ? JSON.parse(view) : view;
    expect(parsed).toMatchObject({
      callback_id: "huddle_nudge_setup",
      title: { text: "Huddle Nudges" },
    });
  });

  function submission(threshold: string, enabled = "on", minPeople = "2") {
    return form({
      payload: JSON.stringify({
        type: "view_submission",
        team: { id: "T999" },
        user: { id: "UA", team_id: "T999" },
        api_app_id: "A1",
        view: {
          id: "V1",
          team_id: "T999",
          type: "modal",
          callback_id: "huddle_nudge_setup",
          state: {
            values: {
              channel: { value: { selected_conversation: "C123" } },
              threshold: { value: { value: threshold } },
              min_people: { value: { value: minPeople } },
              enabled: { value: { selected_option: { value: enabled } } },
            },
          },
        },
      }),
    });
  }

  it("refuses an invalid threshold and saves nothing", async () => {
    const response = await send(submission("501"), {
      contentType: "application/x-www-form-urlencoded",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      response_action: "errors",
      errors: { threshold: "Enter a whole number from 2 to 500." },
    });
    expect(slackRequests).toEqual([]);
    expect(await settingsRows()).toEqual([]);
  });

  it("refuses an invalid minimum of people and saves nothing", async () => {
    const response = await send(submission("3", "on", "1"), {
      contentType: "application/x-www-form-urlencoded",
    });
    expect(await response.json()).toEqual({
      response_action: "errors",
      errors: { min_people: "Enter a whole number from 2 to 20." },
    });
    expect(slackRequests).toEqual([]);
    expect(await settingsRows()).toEqual([]);
  });

  it("closes the form, then joins, saves and confirms", async () => {
    slackResponses["conversations.join"] = () => ({ ok: true });
    slackResponses["chat.postMessage"] = () => ({ ok: true });
    const response = await send(submission("3"), {
      contentType: "application/x-www-form-urlencoded",
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
    expect(slackRequests.map((request) => request.method)).toEqual([
      "conversations.join",
      "chat.postMessage",
    ]);
    expect(await settingsRows()).toEqual([
      expect.objectContaining({
        channel_id: "C123",
        threshold: 3,
        min_people: 2,
        enabled: 1,
        updated_by: "UA",
      }),
    ]);
  });
});

describe("scheduled purge", () => {
  it("deletes records whose expiry has passed", async () => {
    await store.claimThread("C123", "1.0", 1_000);
    await store.claimThread("C123", "2.0", 3_000);
    const ctx = createExecutionContext();
    await worker.scheduled(
      createScheduledController({
        scheduledTime: new Date(2_000_000),
        cron: "17 3 * * *",
      }),
      env,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    const rows = await env.DB.prepare(
      "SELECT thread_ts FROM nudged_threads",
    ).all();
    expect(rows.results).toEqual([{ thread_ts: "2.0" }]);
  });
});
