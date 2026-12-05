import { env } from "cloudflare:workers";
import { d1Store, type Store } from "../../src/store";

export async function resetDatabase() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM channel_settings"),
    env.DB.prepare("DELETE FROM nudged_threads"),
  ]);
}

export function recordingStore(store: Store = d1Store(env.DB)) {
  const calls: (keyof Store)[] = [];
  const recorded = Object.fromEntries(
    (Object.keys(store) as (keyof Store)[]).map((name) => [
      name,
      (...args: unknown[]) => {
        calls.push(name);
        return (store[name] as (...a: unknown[]) => unknown)(...args);
      },
    ]),
  ) as unknown as Store;
  return { store: recorded, calls, inner: store };
}
