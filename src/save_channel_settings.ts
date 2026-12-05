import type { Deps } from "./deps";
import {
  clampMinPeople,
  clampThreshold,
  offConfirmationText,
  offFallbackText,
  setupConfirmationText,
  setupFallbackText,
} from "./nudge_logic";
import type { SetupSubmission } from "./setup_modal";

export type SaveOutcome =
  | {
      saved: true;
      joined: boolean;
      confirmedIn: "channel" | "direct_message" | "nobody";
    }
  | { saved: false; error: string };

export async function saveChannelSettings(
  {
    channelId,
    threshold: requested,
    minPeople: requestedPeople,
    enabled,
    userId,
  }: SetupSubmission & {
    userId: string;
  },
  { store, slack, now, log }: Deps,
): Promise<SaveOutcome> {
  const threshold = clampThreshold(requested);
  const minPeople = clampMinPeople(requestedPeople);
  const where = `channel=${channelId} threshold=${threshold} min_people=${minPeople} enabled=${enabled}`;

  const joined = enabled
    ? (await slack.join({ channel: channelId })).ok
    : false;

  try {
    await store.saveSettings(channelId, {
      threshold,
      minPeople,
      enabled,
      updatedBy: userId,
      updatedAt: now(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`error=${JSON.stringify(message)} ${where}`);
    return { saved: false, error: message };
  }

  const confirmation = await slack.postMessage({
    channel: channelId,
    text: enabled
      ? setupConfirmationText({ threshold, minPeople }, userId)
      : offConfirmationText(userId),
  });
  if (confirmation.ok) {
    log.info(`settings_saved confirmed_in=channel ${where}`);
    return { saved: true, joined, confirmedIn: "channel" };
  }

  const fallback = await slack.postMessage({
    channel: userId,
    text: enabled
      ? setupFallbackText(threshold, channelId)
      : offFallbackText(channelId),
  });
  if (fallback.ok) {
    log.info(`settings_saved confirmed_in=direct_message ${where}`);
    return { saved: true, joined, confirmedIn: "direct_message" };
  }

  log.error(
    `error=${JSON.stringify(`saved but could not tell anyone: ${confirmation.error}, then ${fallback.error}`)} ${where}`,
  );
  return { saved: true, joined, confirmedIn: "nobody" };
}
