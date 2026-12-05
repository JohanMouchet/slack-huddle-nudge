import { describe, expect, it } from "vitest";
import manifest from "../manifest.json";
import {
  APP_DESCRIPTION,
  APP_NAME,
  SETUP_COMMAND,
  SETUP_COMMAND_DESCRIPTION,
} from "../src/nudge_logic";

describe("manifest.json", () => {
  it("uses the names and wording from nudge_logic", () => {
    expect(manifest.display_information.name).toBe(APP_NAME);
    expect(manifest.display_information.description).toBe(APP_DESCRIPTION);
    expect(manifest.features.bot_user.display_name).toBe(APP_NAME);
    expect(manifest.features.slash_commands).toEqual([
      expect.objectContaining({
        command: SETUP_COMMAND,
        description: SETUP_COMMAND_DESCRIPTION,
      }),
    ]);
  });

  it("asks only for the scopes and events the app needs", () => {
    expect(manifest.oauth_config.scopes.bot).toEqual([
      "commands",
      "chat:write",
      "channels:history",
      "groups:history",
      "channels:join",
    ]);
    expect(manifest.settings.event_subscriptions.bot_events).toEqual([
      "message.channels",
      "message.groups",
    ]);
  });

  it("sends events, interactivity and the command to one URL", () => {
    const urls = new Set([
      manifest.settings.event_subscriptions.request_url,
      manifest.settings.interactivity.request_url,
      ...manifest.features.slash_commands.map((command) => command.url),
    ]);
    expect(urls.size).toBe(1);
    expect([...urls][0]).toMatch(
      /^https:\/\/huddle-nudge\.[a-z0-9-]+\.workers\.dev\/slack\/events$/i,
    );
  });

  it("keeps the Messages tab on, read only, and Socket Mode off", () => {
    expect(manifest.features.app_home).toEqual({
      home_tab_enabled: false,
      messages_tab_enabled: true,
      messages_tab_read_only_enabled: true,
    });
    expect(manifest.settings.socket_mode_enabled).toBe(false);
    expect(manifest.settings.interactivity.is_enabled).toBe(true);
  });
});
