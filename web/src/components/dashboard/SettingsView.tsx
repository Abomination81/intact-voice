"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Building2, Database, Eye, EyeOff, Gauge, LoaderCircle, Plus, RotateCw, Send, Trash2, TriangleAlert, UserPlus, Users, Webhook } from "lucide-react";
import { WEBHOOK_EVENTS } from "contract";
import { toApiError, type ApiClientError, type WebhookEndpoint } from "@/lib/client";
import { cn } from "@/lib/cn";
import { dataPolicy } from "@/lib/policy";
import { useDash, useQuery, userLabel } from "./context";
import { PLAN_LABEL, ago, dateTimeLabel, fmt } from "./data";
import { Btn, Card, CardHeader, CopyButton, EASE, Empty, ErrorNote, Field, Modal, PageHeader, Pill, Skeleton, Switch, TableWrap, inputBase, inputCls, td, th, trCls } from "./ui";

const SECTIONS = [
  { id: "general", label: "General", icon: Building2 },
  { id: "team", label: "Team", icon: Users },
  { id: "data", label: "Data handling", icon: Database },
  { id: "limits", label: "Limits", icon: Gauge },
  { id: "webhooks", label: "Webhooks", icon: Webhook },
  { id: "danger", label: "Danger zone", icon: TriangleAlert },
];
type Event = (typeof WEBHOOK_EVENTS)[number];

export function SettingsView() {
  const { workspace, workspaceError, refreshWorkspace } = useDash();
  return (
    <>
      <PageHeader title="Settings" desc={`Workspace settings for ${workspace?.name ?? "your workspace"}. Changes apply to test and live mode.`} />
      {workspaceError && <ErrorNote error={workspaceError} onRetry={() => void refreshWorkspace()} className="mb-4" />}
      <div className="grid gap-8 lg:grid-cols-[200px_1fr]">
        <nav aria-label="Settings sections" className="hidden lg:block">
          <ul className="sticky top-24 space-y-0.5">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex h-9 items-center gap-2.5 rounded-xl px-3 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-black/[.04] hover:text-ink">
                  <s.icon className="size-4 text-muted" strokeWidth={1.75} />{s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-4">
          {workspace ? <General key={workspace.name} /> : <Card className="p-6"><Skeleton className="h-24 w-full" /></Card>}
          <Team />
          <Retention />
          <Limits />
          <Webhooks />
          <Danger />
        </div>
      </div>
    </>
  );
}

/** Saves a workspace patch and reports the outcome. */
function useSaveWorkspace() {
  const { api, setWorkspace, toast } = useDash();
  const [saving, setSaving] = useState(false);
  const save = async (patch: Parameters<typeof api.updateWorkspace>[0], ok: { title: string; desc?: string }) => {
    setSaving(true);
    try { setWorkspace(await api.updateWorkspace(patch)); toast(ok.title, { desc: ok.desc }); return true; }
    catch (e) { toast("Couldn't save", { desc: toApiError(e).message, tone: "warn" }); return false; }
    finally { setSaving(false); }
  };
  return { save, saving };
}

function General() {
  const { workspace } = useDash();
  const { save, saving } = useSaveWorkspace();
  const [name, setName] = useState(workspace!.name);
  const dirty = name.trim() !== workspace!.name && name.trim().length > 0;
  return (
    <Card id="general" className="scroll-mt-24">
      <CardHeader icon={Building2} title="General" desc="How your workspace appears in the dashboard and to support." />
      <div className="grid gap-4 px-5 pb-5 pt-5 sm:grid-cols-2 sm:px-6">
        <Field label="Workspace name" htmlFor="org-name">
          <input id="org-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && dirty) void save({ name: name.trim() }, { title: "Workspace renamed", desc: name.trim() }); }} className={inputCls} />
        </Field>
        <Field label="Workspace ID" hint="Use this when contacting support.">
          <div className={cn(inputBase, "flex h-10 w-full items-center justify-between bg-bg-subtle/60 pl-3 pr-1")}>
            <code className="truncate font-mono text-[12.5px] text-ink-2">{workspace!.id}</code>
            <CopyButton value={workspace!.id} label="Copy workspace ID" size="sm" />
          </div>
        </Field>

      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line bg-bg-subtle/40 px-5 py-3 sm:px-6">
        <AnimatePresence>{dirty && <motion.span initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="mr-auto text-[12.5px] text-muted">Unsaved changes</motion.span>}</AnimatePresence>
        <Btn size="sm" variant="primary" disabled={!dirty || saving} onClick={() => void save({ name: name.trim() }, { title: "Workspace renamed", desc: name.trim() })}>{saving && <LoaderCircle className="animate-spin" />}Save</Btn>
      </div>
    </Card>
  );
}

function Team() {
  const { user, toast } = useDash();
  const me = userLabel(user);
  return (
    <Card id="team" className="scroll-mt-24">
      <CardHeader icon={Users} title={<span className="inline-flex items-center gap-2">Team members <Pill tone="mixed">Not available yet</Pill></span>} desc="One owner per workspace for now. Invites and roles aren’t supported yet."
        action={<Btn size="sm" variant="primary" onClick={() => toast("Team invites aren’t available yet", { desc: "Each account has its own workspace for now.", tone: "info" })}><UserPlus strokeWidth={1.75} />Invite</Btn>} />
      <div className="mt-3">
        <TableWrap>
          <thead><tr><th className={th}>Member</th><th className={th}>Role</th><th className={th}>Signed up</th></tr></thead>
          <tbody>
            <tr className={trCls}>
              <td className={td}>
                <div className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-[11.5px] font-semibold text-white">{me.initials}</span>
                  <div>
                    <p className="font-medium text-ink">{me.name}<span className="ml-1.5 text-[12px] font-normal text-muted">(you)</span></p>
                    <p className="text-[12px] text-muted">{me.email}</p>
                  </div>
                </div>
              </td>
              <td className={td}><Pill tone="accent">Owner</Pill></td>
              <td className={cn(td, "text-[13px]")}>{user.created_at ? ago(Math.floor(Date.parse(user.created_at) / 1000)) : "—"}</td>
            </tr>
          </tbody>
        </TableWrap>
      </div>
    </Card>
  );
}

/** Not a setting any more: text is never kept in logs. Shows what the engine enforces (lib/policy.ts). */
function Retention() {
  const rows = [
    { title: "Request logs", body: dataPolicy.logs },
    { title: "Your text and results", body: dataPolicy.api },
    { title: "Idempotency keys", body: dataPolicy.idempotency },
    { title: "Voice profiles", body: dataPolicy.voiceProfiles },
  ];
  return (
    <Card id="data" className="scroll-mt-24">
      <CardHeader icon={Database} title="Data handling" desc="The same for every workspace. There is nothing to switch on: we don't keep your text. The one exception is a voice profile, which keeps a few short example sentences from its samples until you delete it." />
      <div className="grid gap-3 px-5 pb-5 pt-5 sm:grid-cols-2 sm:px-6">
        {rows.map((o) => (
          <div key={o.title} className="rounded-2xl p-4 hairline">
            <p className="text-[13.5px] font-semibold text-ink">{o.title}</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{o.body}</p>
          </div>
        ))}
      </div>
      <p className="px-5 pb-5 text-[12px] text-muted sm:px-6">Cleanup runs every minute. {dataPolicy.modelProvider}</p>
    </Card>
  );
}

function Limits() {
  const { workspace } = useDash();
  return (
    <Card id="limits" className="scroll-mt-24">
      <CardHeader icon={Gauge} title="Limits" desc={workspace ? `${PLAN_LABEL[workspace.plan]} limits, per API key (test keys have their own limits).` : "Plan limits"} />
      <div className="px-5 pb-5 pt-4 sm:px-6">
        {workspace ? (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line/60 hairline sm:grid-cols-5">
            {[["Requests / min", fmt.int(workspace.limits.rpm)], ["Concurrent", fmt.int(workspace.limits.concurrent)], ["Words / min", fmt.compact(workspace.limits.words_per_min)], ["Jobs in flight", fmt.int(workspace.limits.jobs_in_flight)], ["Voices", workspace.limits.voices >= 1e6 ? "Unlimited" : fmt.int(workspace.limits.voices)]].map(([k, v]) => (
              <div key={k} className="bg-white p-3.5"><dt className="text-[11.5px] text-muted">{k}</dt><dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">{v}</dd></div>
            ))}
          </dl>
        ) : <Skeleton className="h-16 w-full" />}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl p-3 hairline">
          <div>
            <p className="text-[13.5px] font-medium text-ink">Hard limit</p>
            <p className="text-[12px] text-muted">Return 402 when your words run out and pay as you go is off or at its cap.</p>
          </div>
          <Pill tone="accent">Always on</Pill>
        </div>
      </div>
    </Card>
  );
}

function Webhooks() {
  const { api, toast, workspace, setWorkspace } = useDash();
  const hooks = useQuery("settings:webhooks", (signal) => api.webhooks({ signal }));
  const deliveries = useQuery("settings:deliveries", (signal) => api.webhookDeliveries({ signal }));
  const [show, setShow] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<WebhookEndpoint | null>(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<Event[]>(["job.succeeded", "job.failed"]);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [rotateOpen, setRotateOpen] = useState(false);
  const urlOk = /^https?:\/\/[^\s/]+\.?[^\s]*$/i.test(url.trim());
  const rate = (u: string) => {
    const ds = (deliveries.data?.data ?? []).filter((d) => d.url === u && d.status !== "pending");
    return ds.length ? { ok: ds.filter((d) => d.status === "delivered").length / ds.length, n: ds.length } : null;
  };

  const add = async () => {
    if (!urlOk || !events.length || busy) return;
    setBusy(true); setError(null);
    try {
      const e = await api.createWebhook({ url: url.trim(), events });
      hooks.setData((d) => ({ object: "list", data: [...(d?.data ?? []), e] }));
      setAdding(false); setUrl("");
      toast("Endpoint added", { desc: `${e.events.length} events → ${new URL(e.url).host}` });
    } catch (e) { setError(toApiError(e)); } finally { setBusy(false); }
  };
  const remove = async () => {
    const h = removing!;
    setBusy(true);
    try {
      await api.deleteWebhook(h.id);
      hooks.setData((d) => d && { ...d, data: d.data.filter((x) => x.id !== h.id) });
      setRemoving(null);
      toast("Endpoint removed", { desc: h.url, tone: "warn" });
    } catch (e) { toast("Couldn't remove the endpoint", { desc: toApiError(e).message, tone: "warn" }); } finally { setBusy(false); }
  };
  const secret = workspace?.webhook_secret ?? "";
  const toggle = async (h: WebhookEndpoint, enabled: boolean) => {
    setRowBusy(h.id);
    try {
      const e = await api.updateWebhook(h.id, { enabled });
      hooks.setData((d) => d && { ...d, data: d.data.map((x) => (x.id === h.id ? e : x)) });
      toast(enabled ? "Endpoint enabled" : "Endpoint disabled", { desc: h.url, tone: enabled ? "success" : "info" });
    } catch (e) { toast("Couldn't update the endpoint", { desc: toApiError(e).message, tone: "warn" }); } finally { setRowBusy(null); }
  };
  const sendTest = async (h: WebhookEndpoint) => {
    setRowBusy(h.id);
    try {
      await api.testWebhook(h.id);
      toast("Test event queued", { desc: `Signed job.succeeded test → ${new URL(h.url).host}. It shows under Recent deliveries.` });
      setTimeout(deliveries.reload, 2500);
    } catch (e) { toast("Couldn't send a test event", { desc: toApiError(e).message, tone: "warn" }); } finally { setRowBusy(null); }
  };
  const rotate = async () => {
    setBusy(true);
    try {
      const r = await api.rotateWebhookSecret();
      if (workspace) setWorkspace({ ...workspace, webhook_secret: r.webhook_secret });
      setShow(true); setRotateOpen(false);
      toast("Signing secret rotated", { desc: "Update your receivers: signatures made with the old secret no longer verify.", tone: "warn" });
    } catch (e) { toast("Couldn't rotate the secret", { desc: toApiError(e).message, tone: "warn" }); } finally { setBusy(false); }
  };

  return (
    <Card id="webhooks" className="scroll-mt-24">
      <CardHeader icon={Webhook} title="Webhooks" desc="We POST signed JSON events to your endpoints. Verify Webhook-Signature with the workspace signing secret."
        action={<Btn size="sm" variant="primary" onClick={() => { setError(null); setAdding(true); }}><Plus strokeWidth={2} />Add endpoint</Btn>} />

      <div className="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-bg-subtle/70 p-3 sm:mx-6">
        <span className="text-[12.5px] font-medium text-ink-2">Signing secret</span>
        <div className="flex min-w-0 items-center rounded-full bg-white py-0.5 pl-3 pr-0.5 hairline">
          <AnimatePresence mode="wait" initial={false}>
            <motion.code key={show ? "s" : "h"} initial={{ opacity: 0, filter: "blur(4px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0, filter: "blur(4px)" }} transition={{ duration: 0.2 }}
              className="truncate font-mono text-[12px] text-ink-2">
              {!secret ? "…" : show ? secret : `whsec_${"•".repeat(18)}`}
            </motion.code>
          </AnimatePresence>
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide signing secret" : "Reveal signing secret"} disabled={!secret}
            className="ml-1 grid size-7 place-items-center rounded-full text-muted hover:bg-black/[.05] hover:text-ink">
            {show ? <EyeOff className="size-3.5" strokeWidth={1.75} /> : <Eye className="size-3.5" strokeWidth={1.75} />}
          </button>
          {secret && <CopyButton value={secret} label="Copy signing secret" size="sm" />}
        </div>
        <Btn size="sm" variant="ghost" onClick={() => setRotateOpen(true)} disabled={!secret}><RotateCw strokeWidth={1.75} />Rotate</Btn>
        <span className="text-[12px] text-muted">Header format: <code className="font-mono">t=&lt;unix&gt;,v1=&lt;hex HMAC-SHA256 of &quot;t.body&quot;&gt;</code></span>
      </div>

      <ul className="mt-4 border-t border-line">
        {hooks.error && <li className="p-5"><ErrorNote error={hooks.error} onRetry={hooks.reload} /></li>}
        {!hooks.data && !hooks.error && <li className="p-5"><Skeleton className="h-12 w-full" /></li>}
        {hooks.data && !hooks.data.data.length && <li><Empty icon={Webhook} title="No endpoints yet" desc="Add one to get job, voice, usage.threshold and key.revoked events." /></li>}
        <AnimatePresence initial={false}>
          {(hooks.data?.data ?? []).map((h) => {
            const r = rate(h.url);
            return (
              <motion.li key={h.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden border-b border-line/70 last:border-b-0">
                <div className="flex flex-col gap-3 px-5 py-4 sm:px-6 md:flex-row md:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="truncate font-mono text-[13px] text-ink">{h.url}</code>
                      {h.enabled ? <Pill tone="human" dot>Enabled</Pill> : <Pill>Disabled</Pill>}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">{h.events.map((e) => <span key={e} className="rounded-md bg-bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-2 hairline">{e}</span>)}</div>
                    <p className="mt-2 font-mono text-[11.5px] text-muted">{h.id} · added {ago(h.created).toLowerCase()}</p>
                  </div>
                  <div className="flex items-center gap-3 md:flex-col md:items-end">
                    <p className="text-[12px] text-muted tabular-nums">{r ? <><span className={cn("font-medium", r.ok > 0.99 ? "text-human" : "text-[#9a6200]")}>{(r.ok * 100).toFixed(1)}%</span> of {r.n} delivered</> : "No deliveries yet"}</p>
                    <div className="flex items-center gap-1">
                      {rowBusy === h.id && <LoaderCircle className="size-4 animate-spin text-muted" />}
                      <Switch size="sm" label={`${h.enabled ? "Disable" : "Enable"} ${h.url}`} checked={h.enabled} onChange={(on) => { if (rowBusy !== h.id) void toggle(h, on); }} />
                      <Btn size="sm" variant="ghost" disabled={!h.enabled || rowBusy === h.id} onClick={() => void sendTest(h)}><Send strokeWidth={1.75} />Send test event</Btn>
                      <Btn size="sm" variant="dangerGhost" onClick={() => setRemoving(h)} aria-label={`Remove ${h.url}`}><Trash2 strokeWidth={1.75} /></Btn>
                    </div>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      <div className="border-t border-line">
        <div className="flex items-center justify-between px-5 pb-1 pt-4 sm:px-6">
          <h3 className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-ink"><Send className="size-4 text-muted" strokeWidth={1.75} />Recent deliveries</h3>
          <Btn size="sm" variant="ghost" onClick={deliveries.reload}>{deliveries.loading ? <LoaderCircle className="animate-spin" /> : null}Refresh</Btn>
        </div>
        {deliveries.error ? <ErrorNote error={deliveries.error} onRetry={deliveries.reload} className="m-5" /> : deliveries.data && !deliveries.data.data.length ? (
          <p className="px-5 pb-5 pt-2 text-[13px] text-muted sm:px-6">No deliveries yet. Events are sent when async jobs finish, voices become ready or keys are revoked.</p>
        ) : (
          <TableWrap className="mt-2">
            <thead><tr><th className={th}>Event</th><th className={th}>Endpoint</th><th className={th}>Status</th><th className={cn(th, "text-right")}>Attempts</th><th className={th}>Last response</th><th className={th}>Created</th></tr></thead>
            <tbody>
              {!deliveries.data && <tr><td className={td} colSpan={6}><Skeleton className="h-4 w-full" /></td></tr>}
              {(deliveries.data?.data ?? []).slice(0, 20).map((d) => (
                <tr key={d.id} className={trCls}>
                  <td className={cn(td, "font-mono text-[12px] text-ink")}>{d.event_type}</td>
                  <td className={cn(td, "max-w-[240px] truncate font-mono text-[12px]")}>{d.url}</td>
                  <td className={td}>{d.status === "delivered" ? <Pill tone="human" dot>Delivered</Pill> : d.status === "failed" ? <Pill tone="ai" dot>Failed</Pill> : <Pill tone="mixed" dot>Retrying</Pill>}</td>
                  <td className={cn(td, "text-right")}>{d.attempts}</td>
                  <td className={cn(td, "max-w-[220px] truncate text-[12.5px]")}>{d.last_status ? <span className="font-mono">HTTP {d.last_status}</span> : null}{d.last_error && <span className="ml-1 text-muted" title={d.last_error}>{d.last_error}</span>}{!d.last_status && !d.last_error && "—"}</td>
                  <td className={cn(td, "text-[12.5px] text-muted")}>{dateTimeLabel(d.created)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add webhook endpoint" desc="Use a public HTTPS URL in production. Failed deliveries retry after 30 s, then 1, 2, 5, 10 and 20 minutes (about 38 minutes in total), then the delivery is marked failed."
        footer={<><Btn onClick={() => setAdding(false)}>Cancel</Btn><Btn variant="accent" onClick={() => void add()} disabled={!urlOk || events.length === 0 || busy}>{busy && <LoaderCircle className="animate-spin" />}Add endpoint</Btn></>}>
        <div className="space-y-5">
          {error && <ErrorNote error={error} />}
          <Field label="Endpoint URL" htmlFor="hook-url" hint={url && !urlOk ? "Enter a full URL starting with https://" : undefined}>
            <input id="hook-url" data-autofocus value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void add(); }} placeholder="https://example.com/webhooks" className={cn(inputBase, "h-10 w-full bg-white px-3 font-mono text-[13px]")} />
          </Field>
          <fieldset>
            <legend className="mb-2 text-[12.5px] font-medium text-ink-2">Events</legend>
            <div className="flex flex-wrap gap-1.5">
              {WEBHOOK_EVENTS.map((e) => {
                const on = events.includes(e);
                return (
                  <button key={e} type="button" aria-pressed={on} onClick={() => setEvents((xs) => (on ? xs.filter((x) => x !== e) : [...xs, e]))}
                    className={cn("h-8 rounded-full px-3 font-mono text-[12px] transition-all", on ? "bg-ink text-white" : "bg-white text-ink-2 hairline hover:bg-bg-subtle")}>{e}</button>
                );
              })}
            </div>
            {!events.length && <p className="mt-2 text-[12px] text-[#c2381b]">Pick at least one event.</p>}
          </fieldset>
        </div>
      </Modal>

      <Modal open={rotateOpen} onClose={() => setRotateOpen(false)} size="sm" title="Rotate the signing secret?"
        icon={<span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#fff6e5] text-[#9a6200]"><RotateCw className="size-5" strokeWidth={1.75} /></span>}
        desc="A new whsec_ secret signs every delivery from now on. Signatures made with the old secret stop verifying, so update your receivers right after."
        footer={<><Btn onClick={() => setRotateOpen(false)}>Cancel</Btn><Btn variant="danger" disabled={busy} onClick={() => void rotate()}>{busy && <LoaderCircle className="animate-spin" />}Rotate secret</Btn></>} />

      <Modal open={!!removing} onClose={() => setRemoving(null)} size="sm" title="Remove this endpoint?"
        desc={removing && <>Events stop going to <code className="font-mono text-ink-2">{removing.url}</code>. Deliveries already queued may still be attempted.</>}
        footer={<><Btn onClick={() => setRemoving(null)}>Cancel</Btn><Btn variant="danger" disabled={busy} onClick={() => void remove()}>{busy && <LoaderCircle className="animate-spin" />}Remove</Btn></>} />
    </Card>
  );
}

function Danger() {
  const { toast } = useDash();
  return (
    <Card id="danger" className="scroll-mt-24 ring-1 ring-ai/20">
      <CardHeader icon={TriangleAlert} title={<span className="inline-flex items-center gap-2">Danger zone <Pill tone="mixed">Not available yet</Pill></span>} desc="Deleting the workspace revokes every key and deletes voices, logs and webhooks." />
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-5 pt-4 sm:px-6">
        <p className="text-[13px] text-muted">Workspace deletion isn’t self-serve yet. Contact support to close a workspace.</p>
        <Btn variant="danger" size="sm" onClick={() => toast("Contact support to delete a workspace", { tone: "info" })}><Trash2 strokeWidth={1.75} />Delete workspace</Btn>
      </div>
    </Card>
  );
}
