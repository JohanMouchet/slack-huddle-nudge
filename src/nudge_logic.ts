export const APP_NAME = "Huddle Nudge";
export const APP_DESCRIPTION = "Suggests a huddle when a thread gets long";
export const SETUP_COMMAND = "/huddle-nudge";
export const SETUP_COMMAND_DESCRIPTION = "Turn on huddle nudges";
export const FORM_TITLE = "Huddle Nudges";
export const FORM_SUBMIT_LABEL = "Save";
export const CHANNEL_FIELD_LABEL = "Channel";
export const THRESHOLD_FIELD_LABEL = "Replies before I suggest a huddle";
export const MIN_PEOPLE_FIELD_LABEL = "Minimum people in the thread";
export const ENABLED_FIELD_LABEL = "Nudges";
export const ENABLED_ON_LABEL = "On";
export const ENABLED_OFF_LABEL = "Off";
export const DEFAULT_THRESHOLD = 15;
export const MIN_THRESHOLD = 2;
export const MAX_THRESHOLD = 500;
export const DEFAULT_MIN_PEOPLE = 2;
export const LOWEST_MIN_PEOPLE = 2;
export const HIGHEST_MIN_PEOPLE = 20;
export const NUDGE_TTL_DAYS = 180;
export const THREAD_READ_LIMIT = 1000;

const SECONDS_PER_DAY = 24 * 60 * 60;
const SLACKBOT_USER_ID = "USLACKBOT";
const PERSON_SUBTYPES = new Set([undefined, "file_share", "thread_broadcast"]);

export type ThreadMessage = {
  ts?: string;
  user?: string;
  bot_id?: string;
  subtype?: string;
};

export type ThreadParent = ThreadMessage & {
  reply_count?: number;
  reply_users_count?: number;
  reply_users?: string[];
};

export type ThreadSummary = {
  humanReplies: number;
  people: number;
};

export type NudgeReason =
  | "already_nudged"
  | "disabled"
  | "below_threshold"
  | "too_few_people"
  | "nudged";

export type NudgeDecision = {
  nudge: boolean;
  reason: NudgeReason;
};

export type ChannelSettings = {
  threshold: number;
  minPeople: number;
  enabled: boolean;
};

export const DEFAULT_SETTINGS: ChannelSettings = {
  threshold: DEFAULT_THRESHOLD,
  minPeople: DEFAULT_MIN_PEOPLE,
  enabled: true,
};

type Range = { lowest: number; highest: number; fallback: number };

const THRESHOLD_RANGE: Range = {
  lowest: MIN_THRESHOLD,
  highest: MAX_THRESHOLD,
  fallback: DEFAULT_THRESHOLD,
};

const MIN_PEOPLE_RANGE: Range = {
  lowest: LOWEST_MIN_PEOPLE,
  highest: HIGHEST_MIN_PEOPLE,
  fallback: DEFAULT_MIN_PEOPLE,
};

function clampTo(range: Range, value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return range.fallback;
  }
  return Math.min(range.highest, Math.max(range.lowest, Math.round(value)));
}

function isWithin(range: Range, value: number): boolean {
  return (
    Number.isInteger(value) && value >= range.lowest && value <= range.highest
  );
}

function parseWholeNumber(
  range: Range,
  text: string | undefined,
): number | null {
  const trimmed = (text ?? "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return isWithin(range, value) ? value : null;
}

export function clampThreshold(value: unknown): number {
  return clampTo(THRESHOLD_RANGE, value);
}

export function isValidThreshold(value: number): boolean {
  return isWithin(THRESHOLD_RANGE, value);
}

export function parseThresholdInput(text: string | undefined): number | null {
  return parseWholeNumber(THRESHOLD_RANGE, text);
}

export function clampMinPeople(value: unknown): number {
  return clampTo(MIN_PEOPLE_RANGE, value);
}

export function parseMinPeopleInput(text: string | undefined): number | null {
  return parseWholeNumber(MIN_PEOPLE_RANGE, text);
}

export function isPersonSubtype(subtype: string | undefined): boolean {
  return PERSON_SUBTYPES.has(subtype);
}

export function isHumanMessage(message: ThreadMessage): boolean {
  return (
    Boolean(message.user) &&
    message.user !== SLACKBOT_USER_ID &&
    !message.bot_id &&
    isPersonSubtype(message.subtype)
  );
}

export function summariseThread(messages: ThreadMessage[]): ThreadSummary {
  const [parent, ...replies] = messages;
  const humanReplies = replies.filter(isHumanMessage);
  const people = new Set(humanReplies.map((reply) => reply.user));
  if (parent && isHumanMessage(parent)) {
    people.add(parent.user);
  }
  return { humanReplies: humanReplies.length, people: people.size };
}

export function decide({
  humanReplies,
  people,
  threshold,
  minPeople,
  enabled,
  alreadyNudged,
}: ThreadSummary &
  ChannelSettings & { alreadyNudged: boolean }): NudgeDecision {
  if (alreadyNudged) return { nudge: false, reason: "already_nudged" };
  if (!enabled) return { nudge: false, reason: "disabled" };
  if (humanReplies < threshold) {
    return { nudge: false, reason: "below_threshold" };
  }
  if (people < minPeople) return { nudge: false, reason: "too_few_people" };
  return { nudge: true, reason: "nudged" };
}

export function decideBeforeReading({
  enabled,
  alreadyNudged,
}: Pick<ChannelSettings, "enabled"> & {
  alreadyNudged: boolean;
}): NudgeReason | null {
  if (alreadyNudged) return "already_nudged";
  if (!enabled) return "disabled";
  return null;
}

function mostPeopleIn(parent: ThreadParent): number | null {
  const repliers = parent.reply_users_count;
  if (typeof repliers !== "number") return null;
  const listed = parent.reply_users ?? [];
  const starterReplied =
    parent.user !== undefined &&
    listed.length === repliers &&
    listed.includes(parent.user);
  return starterReplied ? repliers : repliers + 1;
}

export function quickLook(
  parent: ThreadParent | undefined,
  { threshold, minPeople }: Pick<ChannelSettings, "threshold" | "minPeople">,
): NudgeReason | null {
  if (!parent) return null;
  if (
    typeof parent.reply_count === "number" &&
    parent.reply_count < threshold
  ) {
    return "below_threshold";
  }
  const mostPeople = mostPeopleIn(parent);
  if (mostPeople !== null && mostPeople < minPeople) return "too_few_people";
  return null;
}

export function nudgedThreadId(channelId: string, threadTs: string): string {
  return `${channelId}:${threadTs}`;
}

export function huddleUrl(teamId: string, channelId: string): string {
  return `https://app.slack.com/huddle/${teamId}/${channelId}`;
}

export function nudgeText(humanReplies: number, url: string): string {
  return `:headphones: This thread has reached ${humanReplies} replies. It might be quicker to talk it through. <${url}|Start a huddle>`;
}

export function setupConfirmationText(
  { threshold, minPeople }: Pick<ChannelSettings, "threshold" | "minPeople">,
  userId: string,
): string {
  return `Huddle nudges are on in this channel. I'll suggest a huddle once a thread reaches ${threshold} replies from ${minPeople} or more people. Set up by <@${userId}>.`;
}

export function setupFallbackText(
  threshold: number,
  channelId: string,
): string {
  return `I saved a threshold of ${threshold} for <#${channelId}>, but I'm not in that channel yet. Type /invite @${APP_NAME} there to turn me on.`;
}

export function offConfirmationText(userId: string): string {
  return `Huddle nudges are off in this channel. Turned off by <@${userId}>.`;
}

export function offFallbackText(channelId: string): string {
  return `I turned huddle nudges off for <#${channelId}>.`;
}

export const CHANNEL_ERROR_TEXT = "Pick a channel.";
export const ENABLED_ERROR_TEXT = "Pick on or off.";

export function thresholdErrorText(): string {
  return `Enter a whole number from ${MIN_THRESHOLD} to ${MAX_THRESHOLD}.`;
}

export function minPeopleErrorText(): string {
  return `Enter a whole number from ${LOWEST_MIN_PEOPLE} to ${HIGHEST_MIN_PEOPLE}.`;
}

export function expiryTimestamp(nowSeconds: number): number {
  return Math.floor(nowSeconds) + NUDGE_TTL_DAYS * SECONDS_PER_DAY;
}
