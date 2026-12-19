/**
 * Two kinds of caller:
 *   API keys      `Authorization: Bearer sk_live_…|sk_test_…`, hashed at rest, scoped, per-key limits
 *   dashboard     `Authorization: Bearer <Supabase access token>`; verified by asking Supabase Auth who the token belongs
 *                 to (works with any signing setup), cached for a minute. The playground picks test or live with `X-Env`.
 *   app           the same session for the web app (/app/v1): limits come from the workspace's web app plan.
 */
import { APP_PLANS, PLANS, type PlanSpec } from "contract";
import * as db from "../db.ts";
import { config } from "../config.ts";

export type Actor = {
  kind: "key" | "user";
  workspace: db.WorkspaceRow;
  env: "test" | "live";
  keyId: string | null;
  userId: string | null;
  scopes: string[];
  /** The plan whose limits apply: the API plan (keys, dashboard) or the web app plan (/app/v1). */
  limits: PlanSpec;
  limitKey: string;
};

export class AuthError extends Error {
  code: "invalid_api_key" | "permission_denied"; param?: string;
  constructor(code: "invalid_api_key" | "permission_denied", message: string, param?: string) { super(message); this.code = code; this.param = param; }
}

const userCache = new Map<string, { id: string; email: string | null; until: number }>();

export async function supabaseUser(token: string, fetchFn: typeof fetch = fetch): Promise<{ id: string; email: string | null } | null> {
  const hit = userCache.get(token);
  if (hit && hit.until > Date.now()) return hit;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!key) throw new Error("SUPABASE_PUBLISHABLE_KEY is not configured");
  const res = await fetchFn(`${config.supabase.url}/auth/v1/user`, { headers: { apikey: key, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) return null;
  const u = (await res.json()) as { id: string; email?: string };
  const v = { id: u.id, email: u.email ?? null, until: Date.now() + 60_000 };
  if (userCache.size > 5000) userCache.clear();
  userCache.set(token, v);
  return v;
}

export async function authenticate(header: string | undefined, envHeader: string | undefined, route: "api" | "dashboard" | "app"): Promise<Actor> {
  const token = /^Bearer\s+(.+)$/i.exec(header ?? "")?.[1]?.trim();
  if (!token) throw new AuthError("invalid_api_key", "Missing Authorization header. Send `Authorization: Bearer sk_…`.");
  if (route === "api") {
    if (!/^sk_(live|test)_[A-Za-z0-9_-]{20,}$/.test(token)) throw new AuthError("invalid_api_key", "Malformed API key.");
    const k = await db.findKeyBySecret(token);
    if (!k || k.revoked_at) throw new AuthError("invalid_api_key", k ? "This API key was revoked." : "Unknown API key.");
    void db.touchKey(k.id);
    const workspace = (await db.getWorkspace(k.workspace_id))!;
    const limits = k.env === "test" ? PLANS.test : PLANS[workspace.plan];
    return { kind: "key", workspace, env: k.env, keyId: k.id, userId: null, scopes: k.scopes, limits, limitKey: "key:" + k.id };
  }
  const user = await supabaseUser(token);
  if (!user) throw new AuthError("invalid_api_key", "Your session expired. Sign in again.");
  const workspace = await db.ensureWorkspace(user.id);
  const env = envHeader === "test" ? "test" : "live";
  const limits = env === "test" ? PLANS.test : route === "app" ? APP_PLANS[workspace.app_plan] : PLANS[workspace.plan];
  return { kind: "user", workspace, env, keyId: null, userId: user.id, scopes: ["rewrite", "detect", "voices", "usage"], limits, limitKey: `${route === "app" ? "app" : "dash"}:${workspace.id}:${env}` };
}

export function requireScope(actor: Actor, scope: string) {
  if (!actor.scopes.includes(scope)) throw new AuthError("permission_denied", `This key does not have the "${scope}" scope.`, scope);
}
