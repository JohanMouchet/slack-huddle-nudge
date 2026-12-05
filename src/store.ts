import {
  type ChannelSettings,
  clampMinPeople,
  clampThreshold,
  DEFAULT_SETTINGS,
  nudgedThreadId,
} from "./nudge_logic";

export type SavedChannelSettings = ChannelSettings & {
  updatedBy: string;
  updatedAt: number;
};

export type ThreadState = {
  settings: ChannelSettings;
  alreadyNudged: boolean;
};

export interface Store {
  readThreadState(channelId: string, threadTs: string): Promise<ThreadState>;
  readSettings(channelId: string): Promise<ChannelSettings>;
  saveSettings(
    channelId: string,
    settings: SavedChannelSettings,
  ): Promise<void>;
  claimThread(
    channelId: string,
    threadTs: string,
    expireTs: number,
  ): Promise<boolean>;
  releaseThread(channelId: string, threadTs: string): Promise<void>;
  purgeExpired(nowSeconds: number): Promise<number>;
}

type SettingsRow = { threshold: number; min_people: number; enabled: number };

function toSettings(row: SettingsRow | undefined): ChannelSettings {
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    threshold: clampThreshold(row.threshold),
    minPeople: clampMinPeople(row.min_people),
    enabled: row.enabled !== 0,
  };
}

export function d1Store(db: D1Database): Store {
  const selectSettings = (channelId: string) =>
    db
      .prepare(
        "SELECT threshold, min_people, enabled FROM channel_settings WHERE channel_id = ?",
      )
      .bind(channelId);

  return {
    async readThreadState(channelId, threadTs) {
      const [settings, nudged] = await db.batch<SettingsRow | { id: string }>([
        selectSettings(channelId),
        db
          .prepare("SELECT id FROM nudged_threads WHERE id = ?")
          .bind(nudgedThreadId(channelId, threadTs)),
      ]);
      return {
        settings: toSettings(settings?.results[0] as SettingsRow | undefined),
        alreadyNudged: (nudged?.results.length ?? 0) > 0,
      };
    },

    async readSettings(channelId) {
      const row = await selectSettings(channelId).first<SettingsRow>();
      return toSettings(row ?? undefined);
    },

    async saveSettings(
      channelId,
      { threshold, minPeople, enabled, updatedBy, updatedAt },
    ) {
      await db
        .prepare(
          `INSERT INTO channel_settings (channel_id, threshold, min_people, enabled, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(channel_id) DO UPDATE SET
             threshold = excluded.threshold,
             min_people = excluded.min_people,
             enabled = excluded.enabled,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`,
        )
        .bind(
          channelId,
          clampThreshold(threshold),
          clampMinPeople(minPeople),
          enabled ? 1 : 0,
          updatedBy,
          Math.floor(updatedAt),
        )
        .run();
    },

    async claimThread(channelId, threadTs, expireTs) {
      const result = await db
        .prepare(
          `INSERT INTO nudged_threads (id, channel_id, thread_ts, expire_ts)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO NOTHING`,
        )
        .bind(
          nudgedThreadId(channelId, threadTs),
          channelId,
          threadTs,
          Math.floor(expireTs),
        )
        .run();
      return result.meta.changes === 1;
    },

    async releaseThread(channelId, threadTs) {
      await db
        .prepare("DELETE FROM nudged_threads WHERE id = ?")
        .bind(nudgedThreadId(channelId, threadTs))
        .run();
    },

    async purgeExpired(nowSeconds) {
      const result = await db
        .prepare("DELETE FROM nudged_threads WHERE expire_ts < ?")
        .bind(Math.floor(nowSeconds))
        .run();
      return result.meta.changes;
    },
  };
}
