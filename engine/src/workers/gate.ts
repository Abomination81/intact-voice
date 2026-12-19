/**
 * Model gate. In local mode at most ONE model process may hold memory at any time (several models
 * loaded together crashed the dev Mac). Every worker call goes through acquire(), which releases the
 * other worker first and serialises callers. In gpu mode the gate only serialises nothing and releases nothing.
 */
import { config } from "../config.ts";

type Holder = "detect" | "humanize";
type Releaser = () => Promise<void>;

const releasers = new Map<Holder, Releaser>();
let current: Holder | null = null;
let chain: Promise<unknown> = Promise.resolve();

export function registerReleaser(holder: Holder, fn: Releaser) {
  releasers.set(holder, fn);
}

/** Run fn while `holder` owns the model slot. In local mode, other holders are released first and calls queue up. */
export function withModel<T>(holder: Holder, fn: () => Promise<T>): Promise<T> {
  if (config.mode !== "local") return fn();
  const run = async () => {
    if (current && current !== holder) {
      await releasers.get(current)?.();
      current = null;
    }
    current = holder;
    return fn();
  };
  const next = chain.then(run, run);
  chain = next.catch(() => {});
  return next;
}

export async function releaseAll() {
  for (const fn of releasers.values()) await fn().catch(() => {});
  current = null;
}
