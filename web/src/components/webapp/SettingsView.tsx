"use client";
/**
 * Profile, sign-in methods and editor defaults. Name and email changes go to Supabase Auth directly from the browser
 * (the email change sends a confirmation link that returns through /auth/callback). There are no passwords: the
 * Sign-in methods card lists linked providers and can link another. Editor defaults are kept in this browser only.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { KeyRound, LoaderCircle, Mail, SlidersHorizontal, SquareTerminal, TriangleAlert, User } from "lucide-react";
import { PLATFORMS } from "contract";
import { brand } from "@/lib/brand";
import { methodEnabled, supabase } from "@/lib/supabase";
import { CALLBACK_MESSAGE, METHOD_LABEL, PENDING_KEY, authMethods, isCallbackError, isOAuthProvider, oauthOptions, pendingAuth, type OAuthProvider } from "@/lib/auth-flow";
import { GoogleIcon, MicrosoftIcon } from "@/components/auth/ProviderIcons";
import { cn } from "@/lib/cn";
import { useDash, useQuery, userLabel } from "@/components/dashboard/context";
import { Btn, Card, CardHeader, Field, PageHeader, linkBtn, inputCls } from "@/components/dashboard/ui";
import { useApp } from "./context";
import { DEFAULTS_KEY, readDefaults, type EditorDefaults } from "./Editor";
import { PLATFORM_LABEL } from "./results";

const authMessage = (e: unknown) => (e as { message?: string }).message ?? "Something went wrong.";

export function AppSettingsView() {
  return (
    <>
      <PageHeader title="Settings" desc="Your profile, sign-in details and editor defaults." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Profile />
        <EmailCard />
        <SignInMethods />
        <Defaults />
      </div>
      <ApiLink />
      <DangerZone />
    </>
  );
}

function Profile() {
  const { toast, user } = useDash();
  const me = userLabel(user);
  const [name, setName] = useState(me.name);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const { error } = await supabase().auth.updateUser({ data: { full_name: name.trim() } });
    setSaving(false);
    if (error) toast("Couldn't save", { desc: authMessage(error), tone: "warn" }); else toast("Profile saved", { desc: name.trim() });
  };
  return (
    <Card>
      <CardHeader icon={User} title="Profile" desc={user.created_at ? `Member since ${new Date(user.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : undefined} />
      <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-ink text-[15px] font-semibold text-white">{name.split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "?"}</span>
          <p className="text-[12.5px] text-muted">Your initials are shown in the app.</p>
        </div>
        <Field label="Full name" htmlFor="st-name"><input id="st-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls} /></Field>
        <div className="flex justify-end"><Btn variant="primary" size="sm" disabled={saving || !name.trim() || name.trim() === me.name} onClick={() => void save()}>{saving && <LoaderCircle className="animate-spin" />}Save</Btn></div>
      </div>
    </Card>
  );
}

function EmailCard() {
  const { toast, user } = useDash();
  const current = user.email ?? "";
  const [email, setEmail] = useState(current);
  const [saving, setSaving] = useState(false);
  const valid = /^\S+@\S+\.\S+$/.test(email);
  const save = async () => {
    setSaving(true);
    const { error } = await supabase().auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/app/settings")}` });
    setSaving(false);
    if (error) toast("Couldn't change email", { desc: authMessage(error), tone: "warn" }); else toast("Confirmation sent", { desc: `Open the link sent to ${email.trim()} to switch.`, tone: "info" });
  };
  return (
    <Card>
      <CardHeader icon={Mail} title="Email" desc="Used to sign in, and for receipts" />
      <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
        <Field label="Email address" htmlFor="st-email" hint={email !== current && valid ? "We'll send a link to confirm the new address before switching." : undefined}>
          <input id="st-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={!valid} className={cn(inputCls, !valid && "shadow-[inset_0_0_0_1px_var(--ai)]")} />
        </Field>
        <div className="flex justify-end"><Btn variant="primary" size="sm" disabled={saving || !valid || email.trim() === current} onClick={() => void save()}>{saving && <LoaderCircle className="animate-spin" />}Change email</Btn></div>
      </div>
    </Card>
  );
}

/** Linked sign-in methods (Supabase identities). There are no passwords; people sign in with Google, Microsoft or an email link. */
function SignInMethods() {
  const { toast, user } = useDash();
  const [busy, setBusy] = useState<OAuthProvider | null>(null);
  const identities = user.identities ?? [];
  const linked = new Set(identities.map((i) => i.provider));
  const addable = authMethods(process.env.NEXT_PUBLIC_AUTH_PROVIDERS).filter(isOAuthProvider).filter((p) => !linked.has(p));

  // A failed link comes back from /auth/callback as ?auth_error=…
  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("auth_error");
    if (!isCallbackError(reason)) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    toast("Couldn't add that sign-in method", { desc: CALLBACK_MESSAGE[reason], tone: "warn" });
  }, [toast]);

  const add = async (provider: OAuthProvider) => {
    setBusy(provider);
    try {
      if (!(await methodEnabled(provider))) throw new Error("provider is not enabled");
      try { sessionStorage.setItem(PENDING_KEY, pendingAuth(provider, "link", null)); } catch { /* storage blocked */ }
      const redirectTo = new URL(`/auth/callback?next=${encodeURIComponent("/app/settings")}`, window.location.origin).href;
      const { error } = await supabase().auth.linkIdentity({ provider, options: oauthOptions(provider, redirectTo) });
      if (error) throw error;
    } catch (e) {
      const msg = authMessage(e);
      toast(`Couldn't connect ${METHOD_LABEL[provider]}`, {
        desc: /not enabled|manual linking|linking is disabled/i.test(msg) ? "Adding another sign-in method isn't switched on yet." : "Try again in a moment.",
        tone: "warn",
      });
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader icon={KeyRound} title="Sign-in methods" desc="How you sign in. There's no password to manage." />
      <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
        <ul className="divide-y divide-line rounded-xl hairline">
          {identities.length === 0 && <li className="px-3.5 py-3 text-[13px] text-muted">Email link to {user.email}</li>}
          {identities.map((i) => {
            const method = i.provider === "email" ? "email" : isOAuthProvider(i.provider) ? i.provider : null;
            const address = typeof i.identity_data?.email === "string" ? i.identity_data.email : user.email;
            return (
              <li key={i.identity_id ?? i.id} className="flex items-center gap-3 px-3.5 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-bg-subtle hairline">
                  {method === "google" ? <GoogleIcon className="size-4" /> : method === "azure" ? <MicrosoftIcon className="size-[15px]" /> : <Mail className="size-4 text-muted" strokeWidth={1.75} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-medium text-ink">{method ? METHOD_LABEL[method] : i.provider}</p>
                  <p className="truncate text-[12.5px] text-muted">{address}{i.created_at ? ` · added ${new Date(i.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}</p>
                </div>
              </li>
            );
          })}
        </ul>
        {addable.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {addable.map((p) => (
              <Btn key={p} size="sm" disabled={busy !== null} onClick={() => void add(p)}>
                {busy === p ? <LoaderCircle className="animate-spin" /> : p === "google" ? <GoogleIcon className="size-4" /> : <MicrosoftIcon className="size-[15px]" />}
                Connect {METHOD_LABEL[p]}
              </Btn>
            ))}
          </div>
        )}
        {authMethods(process.env.NEXT_PUBLIC_AUTH_PROVIDERS).includes("email") && (
          <p className="text-[12px] leading-relaxed text-muted">You can also sign in with a one-time link sent to {user.email}.</p>
        )}
      </div>
    </Card>
  );
}

function Defaults() {
  const { toast } = useDash();
  const { api, conn } = useApp();
  const voices = useQuery(conn === "ok" ? "app:voices" : null, (signal) => api.voices({ signal }));
  const [d, setD] = useState<EditorDefaults>(readDefaults);
  const save = () => {
    try { localStorage.setItem(DEFAULTS_KEY, JSON.stringify(d)); toast("Editor defaults saved", { desc: "In this browser." }); }
    catch { toast("Couldn't save", { desc: "This browser blocked local storage.", tone: "warn" }); }
  };
  return (
    <Card>
      <CardHeader icon={SlidersHorizontal} title="Editor defaults" desc="What the editor starts with, in this browser" />
      <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Default voice" htmlFor="st-voice">
            <select id="st-voice" value={d.voice ?? ""} onChange={(e) => setD({ ...d, voice: e.target.value || undefined })} className={cn(inputCls, "cursor-pointer")}>
              <option value="">No voice</option>
              {(voices.data?.data ?? []).filter((v) => v.status === "ready").map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </Field>
          <Field label="Default platform" htmlFor="st-platform">
            <select id="st-platform" value={d.platform ?? "linkedin"} onChange={(e) => setD({ ...d, platform: e.target.value as EditorDefaults["platform"] })} className={cn(inputCls, "cursor-pointer")}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
            </select>
          </Field>
          <Field label="Default strength" htmlFor="st-strength">
            <select id="st-strength" value={d.strength ?? "standard"} onChange={(e) => setD({ ...d, strength: e.target.value as EditorDefaults["strength"] })} className={cn(inputCls, "cursor-pointer")}>
              <option value="light">Light</option><option value="standard">Standard</option><option value="deep">Deep (Pro and above)</option>
            </select>
          </Field>
          <Field label="Fact check" htmlFor="st-fidelity">
            <select id="st-fidelity" value={d.fidelity ?? "strict"} onChange={(e) => setD({ ...d, fidelity: e.target.value as EditorDefaults["fidelity"] })} className={cn(inputCls, "cursor-pointer")}>
              <option value="strict">Strict: stop if a fact would change</option><option value="standard">Standard: flag changed facts</option>
            </select>
          </Field>
        </div>
        <div className="flex justify-end"><Btn variant="primary" size="sm" onClick={save}>Save</Btn></div>
      </div>
    </Card>
  );
}

function ApiLink() {
  const { account } = useApp();
  if (!account || account.api_plan === "none") return null;
  return (
    <Card className="mt-4 p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-bg-subtle text-ink-2 hairline"><SquareTerminal className="size-4" strokeWidth={1.75} /></span>
          <div>
            <p className="text-[14.5px] font-medium text-ink">You also have an API plan</p>
            <p className="mt-0.5 text-[13px] text-muted">API keys, request logs, webhooks and API billing live in the API console. Voices are shared.</p>
          </div>
        </div>
        <Link href="/dashboard" className={linkBtn("secondary", "sm")}>Open the API console</Link>
      </div>
    </Card>
  );
}

function DangerZone() {
  return (
    <section className="mt-8 rounded-[20px] bg-white p-5 ring-1 ring-ai/25 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ai/10 text-[#B03A0B]"><TriangleAlert className="size-4" strokeWidth={1.75} /></span>
          <div>
            <p className="text-[14.5px] font-medium text-ink">Delete account</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted">Self-serve deletion isn&apos;t available yet. Email us from your account address and we&apos;ll delete your voice profiles, settings and account details and cancel any subscription. Cancel first in Billing if you only want to stop paying.</p>
          </div>
        </div>
        <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("Delete my account")}`} className={linkBtn("dangerGhost")}>Email support</a>
      </div>
    </section>
  );
}
