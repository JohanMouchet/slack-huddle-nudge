import type { SlackClient } from "./slack_client";
import type { Store } from "./store";

export type Logger = {
  info(line: string): void;
  error(line: string): void;
};

export type Deps = {
  store: Store;
  slack: SlackClient;
  now: () => number;
  log: Logger;
};
