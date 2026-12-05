import type { ModalView } from "slack-cloudflare-workers";
import type { Deps } from "./deps";
import {
  CHANNEL_ERROR_TEXT,
  CHANNEL_FIELD_LABEL,
  type ChannelSettings,
  DEFAULT_SETTINGS,
  ENABLED_ERROR_TEXT,
  ENABLED_FIELD_LABEL,
  ENABLED_OFF_LABEL,
  ENABLED_ON_LABEL,
  FORM_SUBMIT_LABEL,
  FORM_TITLE,
  HIGHEST_MIN_PEOPLE,
  LOWEST_MIN_PEOPLE,
  MAX_THRESHOLD,
  MIN_PEOPLE_FIELD_LABEL,
  MIN_THRESHOLD,
  minPeopleErrorText,
  parseMinPeopleInput,
  parseThresholdInput,
  THRESHOLD_FIELD_LABEL,
  thresholdErrorText,
} from "./nudge_logic";

export const SETUP_VIEW_CALLBACK_ID = "huddle_nudge_setup";

const CHANNEL_BLOCK = "channel";
const THRESHOLD_BLOCK = "threshold";
const MIN_PEOPLE_BLOCK = "min_people";
const ENABLED_BLOCK = "enabled";
const FIELD_ACTION = "value";
const ON = "on";
const OFF = "off";

export type SetupSubmission = {
  channelId: string;
  threshold: number;
  minPeople: number;
  enabled: boolean;
};

type SubmittedValue = {
  selected_conversation?: string | null;
  value?: string | null;
  selected_option?: { value: string } | null;
};

export type SubmittedView = {
  state: { values: Record<string, Record<string, SubmittedValue>> };
};

export type SubmissionResult =
  | { ok: true; submission: SetupSubmission }
  | { ok: false; errors: Record<string, string> };

export function channelFromCommand(
  channelId: string | undefined,
  channelName: string | undefined,
): string | null {
  if (!channelId || channelId.startsWith("D")) return null;
  if (channelName === "directmessage" || channelName?.startsWith("mpdm-")) {
    return null;
  }
  return channelId;
}

function plainText(text: string) {
  return { type: "plain_text" as const, text };
}

export function buildSetupModal(
  channelId: string | null,
  settings: ChannelSettings,
): ModalView {
  const onOption = { text: plainText(ENABLED_ON_LABEL), value: ON };
  const offOption = { text: plainText(ENABLED_OFF_LABEL), value: OFF };
  return {
    type: "modal",
    callback_id: SETUP_VIEW_CALLBACK_ID,
    title: plainText(FORM_TITLE),
    submit: plainText(FORM_SUBMIT_LABEL),
    blocks: [
      {
        type: "input",
        block_id: CHANNEL_BLOCK,
        label: plainText(CHANNEL_FIELD_LABEL),
        element: {
          type: "conversations_select",
          action_id: FIELD_ACTION,
          filter: { include: ["public", "private"], exclude_bot_users: true },
          ...(channelId ? { initial_conversation: channelId } : {}),
        },
      },
      {
        type: "input",
        block_id: THRESHOLD_BLOCK,
        label: plainText(THRESHOLD_FIELD_LABEL),
        element: {
          type: "number_input",
          action_id: FIELD_ACTION,
          is_decimal_allowed: false,
          min_value: String(MIN_THRESHOLD),
          max_value: String(MAX_THRESHOLD),
          initial_value: String(settings.threshold),
        },
      },
      {
        type: "input",
        block_id: MIN_PEOPLE_BLOCK,
        label: plainText(MIN_PEOPLE_FIELD_LABEL),
        element: {
          type: "number_input",
          action_id: FIELD_ACTION,
          is_decimal_allowed: false,
          min_value: String(LOWEST_MIN_PEOPLE),
          max_value: String(HIGHEST_MIN_PEOPLE),
          initial_value: String(settings.minPeople),
        },
      },
      {
        type: "input",
        block_id: ENABLED_BLOCK,
        label: plainText(ENABLED_FIELD_LABEL),
        element: {
          type: "radio_buttons",
          action_id: FIELD_ACTION,
          options: [onOption, offOption],
          initial_option: settings.enabled ? onOption : offOption,
        },
      },
    ],
  };
}

export function readSetupSubmission(view: SubmittedView): SubmissionResult {
  const field = (block: string) => view.state.values[block]?.[FIELD_ACTION];
  const channelId = field(CHANNEL_BLOCK)?.selected_conversation;
  const threshold = parseThresholdInput(
    field(THRESHOLD_BLOCK)?.value ?? undefined,
  );
  const minPeople = parseMinPeopleInput(
    field(MIN_PEOPLE_BLOCK)?.value ?? undefined,
  );
  const enabledValue = field(ENABLED_BLOCK)?.selected_option?.value;

  const errors: Record<string, string> = {};
  if (!channelId) errors[CHANNEL_BLOCK] = CHANNEL_ERROR_TEXT;
  if (threshold === null) errors[THRESHOLD_BLOCK] = thresholdErrorText();
  if (minPeople === null) errors[MIN_PEOPLE_BLOCK] = minPeopleErrorText();
  if (enabledValue !== ON && enabledValue !== OFF) {
    errors[ENABLED_BLOCK] = ENABLED_ERROR_TEXT;
  }
  if (
    !channelId ||
    threshold === null ||
    minPeople === null ||
    Object.keys(errors).length > 0
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    submission: {
      channelId,
      threshold,
      minPeople,
      enabled: enabledValue === ON,
    },
  };
}

export async function openSetupModal(
  {
    triggerId,
    channelId,
    channelName,
  }: { triggerId: string; channelId?: string; channelName?: string },
  { store, slack, log }: Pick<Deps, "store" | "slack" | "log">,
): Promise<boolean> {
  try {
    const channel = channelFromCommand(channelId, channelName);
    const settings = channel
      ? await store.readSettings(channel)
      : { ...DEFAULT_SETTINGS };
    const opened = await slack.openView({
      trigger_id: triggerId,
      view: buildSetupModal(channel, settings),
    });
    if (!opened.ok) {
      log.error(
        `error=${JSON.stringify(`views.open failed: ${opened.error}`)}`,
      );
    }
    return opened.ok;
  } catch (error) {
    log.error(
      `error=${JSON.stringify(error instanceof Error ? error.message : String(error))}`,
    );
    return false;
  }
}
