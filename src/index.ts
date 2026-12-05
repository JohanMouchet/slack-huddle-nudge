import {
  type Authorize,
  type PreAuthorizeMiddleware,
  SlackApp,
  type SlackEdgeAppEnv,
} from "slack-cloudflare-workers";
import { asPersonThreadReply, checkAndNudge } from "./check_and_nudge";
import type { Deps, Logger } from "./deps";
import { SETUP_COMMAND } from "./nudge_logic";
import { saveChannelSettings } from "./save_channel_settings";
import {
  openSetupModal,
  readSetupSubmission,
  SETUP_VIEW_CALLBACK_ID,
  type SubmittedView,
} from "./setup_modal";
import { createSlackClient } from "./slack_client";
import { d1Store } from "./store";

export type AppEnv = Env & SlackEdgeAppEnv;

export const consoleLogger: Logger = {
  info: (line) => console.log(line),
  error: (line) => console.error(line),
};

export const dropBeforeAuthorize: PreAuthorizeMiddleware<AppEnv> = async ({
  body,
  retryNum,
}) => {
  if (retryNum !== undefined) return { status: 200, body: "" };
  if (body.type === "event_callback" && !asPersonThreadReply(body.event)) {
    return { status: 200, body: "" };
  }
};

export const authorizeFromEnv: Authorize<AppEnv> = async ({
  env,
  context,
}) => ({
  botToken: env.SLACK_BOT_TOKEN,
  botId: "",
  botUserId: "",
  botScopes: [],
  teamId: context.teamId,
  enterpriseId: context.enterpriseId,
});

export function buildDeps(env: AppEnv): Deps {
  return {
    store: d1Store(env.DB),
    slack: createSlackClient(env.SLACK_BOT_TOKEN),
    now: () => Date.now() / 1000,
    log: consoleLogger,
  };
}

export function buildApp(env: AppEnv, deps: Deps = buildDeps(env)) {
  return new SlackApp<AppEnv>({
    env,
    authorize: authorizeFromEnv,
    ignoreSelfEvents: false,
    socketMode: false,
    routes: { events: "/slack/events" },
  })
    .beforeAuthorize(dropBeforeAuthorize)
    .event("message", async ({ payload, context }) => {
      const reply = asPersonThreadReply(payload);
      if (!reply) return;
      if (!context.teamId) {
        deps.log.error('error="event has no team id"');
        return;
      }
      await checkAndNudge(reply, context.teamId, deps);
    })
    .command(
      SETUP_COMMAND,
      async () => undefined,
      async ({ payload }) => {
        await openSetupModal(
          {
            triggerId: payload.trigger_id,
            channelId: payload.channel_id,
            channelName: payload.channel_name,
          },
          deps,
        );
      },
    )
    .viewSubmission(
      SETUP_VIEW_CALLBACK_ID,
      async ({ payload }) => {
        const result = readSetupSubmission(
          payload.view as unknown as SubmittedView,
        );
        if (!result.ok) {
          return { response_action: "errors", errors: result.errors };
        }
        return undefined;
      },
      async ({ payload }) => {
        const result = readSetupSubmission(
          payload.view as unknown as SubmittedView,
        );
        if (!result.ok) return;
        await saveChannelSettings(
          { ...result.submission, userId: payload.user.id },
          deps,
        );
      },
    );
}

export async function purgeExpiredThreads(
  env: AppEnv,
  nowSeconds: number,
  log: Logger = consoleLogger,
): Promise<number> {
  const removed = await d1Store(env.DB).purgeExpired(nowSeconds);
  log.info(`purged=${removed}`);
  return removed;
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    return buildApp(env as AppEnv).run(request, ctx);
  },
  async scheduled(controller, env, ctx): Promise<void> {
    ctx.waitUntil(
      purgeExpiredThreads(env as AppEnv, controller.scheduledTime / 1000),
    );
  },
} satisfies ExportedHandler<Env>;
