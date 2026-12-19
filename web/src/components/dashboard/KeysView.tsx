"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Ban, Check, KeyRound, LoaderCircle, LockKeyhole, Plus, ShieldAlert, TriangleAlert } from "lucide-react";
import { KEY_SCOPES, PLANS } from "contract";
import { toApiError, type ApiClientError, type ApiKey } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useDash, useQuery } from "./context";
import { addDays, ago, dateLabel, fmt, today } from "./data";
import { Btn, Card, CardHeader, CopyButton, EASE, Empty, ErrorNote, Field, Modal, PageHeader, Pill, Segmented, SkeletonRows, Switch, TableWrap, inputCls, td, th, trCls, useCopy } from "./ui";

type Scope = (typeof KEY_SCOPES)[number];
type Key = ApiKey & { fresh?: boolean };

const SCOPES: { id: Scope; label: string; desc: string }[] = [
  { id: "rewrite", label: "Rewrite", desc: "POST /rewrite" },
  { id: "detect", label: "Detect", desc: "POST /detect" },
  { id: "voices", label: "Voices", desc: "Create and read voices" },
  { id: "usage", label: "Usage (read)", desc: "GET /usage" },
];

export function KeysView({ openNew = false }: { openNew?: boolean }) {
  const { api, env, toast, workspace } = useDash();
  const list = useQuery("keys", (signal) => api.keys({ signal }));
  const end = today();
  const usage = useQuery(`keys:usage:${end}`, (signal) => api.usage({ start: addDays(end, -29), end, group_by: "key" }, { signal }));
  const [fresh, setFresh] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(openNew);
  const [revoking, setRevokingKey] = useState<Key | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const setRevoking = (k: Key | null) => { if (k) setRevokingKey(k); setRevokeOpen(!!k); };
  const [showRevoked, setShowRevoked] = useState(true);
  const keys: Key[] = (list.data?.data ?? []).map((k) => ({ ...k, fresh: k.id === fresh }));
  const visible = keys.filter((k) => showRevoked || !k.revoked);
  const active = keys.filter((k) => !k.revoked).length;
  const words = new Map((usage.data?.data ?? []).map((u) => [u.bucket, u.words]));
  const rpm = (k: Key) => (k.env === "test" ? PLANS.test.rpm : workspace?.limits.rpm ?? PLANS.none.rpm);

  const revoke = async () => {
    const k = revoking!;
    setBusy(true);
    try {
      const updated = await api.revokeKey(k.id);
      list.setData((d) => d && { ...d, data: d.data.map((x) => (x.id === k.id ? updated : x)) });
      setRevoking(null);
      toast("Key revoked", { desc: `${k.name} · ${k.prefix}`, tone: "warn" });
    } catch (e) {
      toast("Couldn't revoke the key", { desc: toApiError(e).message, tone: "warn" });
    } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="API keys" desc="Keys authenticate requests to the API. Scope each key to the endpoints it needs. Limits follow your plan."
        actions={<Btn variant="accent" onClick={() => setCreateOpen(true)}><Plus strokeWidth={2} />Create key</Btn>} />

      <div className="mb-4 flex items-start gap-3 rounded-2xl bg-accent-soft/60 px-4 py-3 text-[13px] text-accent-ink ring-1 ring-inset ring-accent/15">
        <LockKeyhole className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
        <p>Secret keys can call the API on your behalf. Keep them on your server, never in browser or mobile code. Test keys (<code className="font-mono">sk_test_</code>) never bill.</p>
      </div>

      <Card>
        <CardHeader title={<span className="tabular-nums">{list.data ? `${active} active ${active === 1 ? "key" : "keys"}` : "Keys"}</span>} desc="Last used is updated within a minute of each request."
          action={<label className="inline-flex items-center gap-2 text-[12.5px] text-muted">Show revoked<Switch size="sm" label="Show revoked keys" checked={showRevoked} onChange={setShowRevoked} /></label>} />
        <div className="mt-3">
          {list.error ? <ErrorNote error={list.error} onRetry={list.reload} className="mx-5 mb-5 sm:mx-6" /> : list.data && !visible.length ? (
            <Empty icon={KeyRound} title={keys.length ? "No active keys" : "No API keys yet"} desc="Create a test key to try the API without using your words."
              action={<Btn size="sm" variant="primary" onClick={() => setCreateOpen(true)}><Plus strokeWidth={2} />Create key</Btn>} />
          ) : (
          <TableWrap>
            <thead>
              <tr><th className={th}>Name</th><th className={th}>Secret key</th><th className={th}>Scopes</th><th className={th}>Limits</th><th className={th}>Last used</th><th className={cn(th, "text-right")}>Words (30d)</th><th className={th}><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {!list.data && <SkeletonRows rows={3} cols={7} />}
              <AnimatePresence initial={false}>
                {visible.map((k) => {
                  const revoked = !!k.revoked;
                  return (
                    <motion.tr key={k.id} layout="position"
                      initial={k.fresh ? { opacity: 0, backgroundColor: "rgba(18,161,80,.12)" } : false}
                      animate={{ opacity: revoked ? 0.55 : 1, backgroundColor: "rgba(18,161,80,0)" }} exit={{ opacity: 0 }} transition={{ duration: k.fresh ? 1.8 : 0.35, ease: EASE }}
                      className={trCls}>
                      <td className={td}>
                        <p className="font-medium text-ink">{k.name}</p>
                        <p className="text-[12px] text-muted">Created {dateLabel(k.created)}</p>
                      </td>
                      <td className={td}>
                        <div className="flex items-center gap-1">
                          <Pill tone={k.env === "live" ? "human" : "mixed"} className="mr-1.5 uppercase tracking-wide">{k.env}</Pill>
                          <code className="font-mono text-[12.5px] text-ink-2">{k.prefix}</code>
                          {!revoked && <CopyButton value={k.id} label={`Copy key ID ${k.id}`} size="sm" />}
                        </div>
                      </td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1">{k.scopes.map((sc) => <span key={sc} className="rounded-md bg-bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink-2 hairline">{sc}</span>)}</div>
                      </td>
                      <td className={td}>
                        <p className="text-ink-2">{rpm(k)} req/min</p>
                        <p className="text-[12px] text-muted">{k.env === "test" ? "Test limits" : "Plan limits"}</p>
                      </td>
                      <td className={cn(td, "text-[13px]")}>{revoked ? <Pill><Ban className="size-3" />Revoked {ago(k.revoked)}</Pill> : ago(k.last_used)}</td>
                      <td className={cn(td, "text-right")}>{k.env === "test" ? <span className="text-muted" title="Test keys are never billed">—</span> : words.get(k.id) ? fmt.compact(words.get(k.id)!) : "0"}</td>
                      <td className={cn(td, "text-right")}>
                        {!revoked && (
                          <div className="flex justify-end gap-1">
                            <Btn size="sm" variant="dangerGhost" onClick={() => setRevoking(k)} aria-label={`Revoke ${k.name}`}>Revoke</Btn>
                          </div>
                        )}
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </TableWrap>
          )}
        </div>
      </Card>

      <CreateKeyModal key={env} open={createOpen} onClose={() => setCreateOpen(false)}
        onCreate={(k) => { setFresh(k.id); list.setData((d) => ({ object: "list", data: [k, ...(d?.data ?? []).filter((x) => x.id !== k.id)] })); }} />

      <Modal open={revokeOpen} onClose={() => setRevoking(null)} size="sm" title="Revoke this key?"
        icon={<span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-ai/10 text-[#c2381b]"><ShieldAlert className="size-5" strokeWidth={1.75} /></span>}
        desc={revoking && <>Requests using <code className="font-mono text-ink-2">{revoking.prefix}</code> will fail with 401 immediately. This can’t be undone.</>}
        footer={<>
          <Btn onClick={() => setRevoking(null)}>Cancel</Btn>
          <Btn variant="danger" disabled={busy} onClick={() => void revoke()}>{busy && <LoaderCircle className="animate-spin" />}Revoke key</Btn>
        </>}>
        {revoking && (
          <div className="rounded-2xl bg-bg-subtle p-3.5 text-[13px]">
            <p className="font-medium text-ink">{revoking.name}</p>
            <p className="mt-0.5 text-muted">Last used {ago(revoking.last_used).toLowerCase()} · {revoking.env} key</p>
          </div>
        )}
      </Modal>
    </>
  );
}

function CreateKeyModal({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (k: ApiKey) => void }) {
  const { api, env: dashEnv, toast } = useDash();
  const [step, setStep] = useState<"form" | "reveal">("form");
  const [name, setName] = useState("");
  const [env, setEnv] = useState<"live" | "test">(dashEnv);
  const [scopes, setScopes] = useState<Scope[]>([...KEY_SCOPES]);
  const [secret, setSecret] = useState("");
  const [stored, setStored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);

  const close = () => {
    onClose();
    setTimeout(() => { setStep("form"); setName(""); setSecret(""); setStored(false); setError(null); setScopes([...KEY_SCOPES]); }, 300);
  };
  const create = async () => {
    if (busy || !scopes.length) return;
    setBusy(true); setError(null);
    try {
      const k = await api.createKey({ name: name.trim() || "Untitled key", env, scopes });
      setSecret(k.secret ?? "");
      setStep("reveal");
      onCreate({ ...k, secret: undefined });
      toast("Key created", { desc: `${k.name} · ${k.prefix}` });
    } catch (e) {
      setError(toApiError(e));
    } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={close} title={step === "form" ? "Create a secret key" : "Save your secret key"}
      icon={<span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl transition-colors", step === "form" ? "bg-accent-soft text-accent" : "bg-human/10 text-human")}>{step === "form" ? <KeyRound className="size-5" strokeWidth={1.75} /> : <Check className="size-5" strokeWidth={2.25} />}</span>}
      desc={step === "form" ? "Give it a name you'll recognise in logs and usage." : "For security, this is the only time the full key is shown."}
      footer={step === "form" ? (
        <>
          <Btn onClick={close}>Cancel</Btn>
          <Btn variant="accent" onClick={() => void create()} disabled={scopes.length === 0 || busy}>{busy && <LoaderCircle className="animate-spin" />}Create key</Btn>
        </>
      ) : (
        <Btn variant="primary" onClick={close} disabled={!stored}>Done</Btn>
      )}>
      <AnimatePresence mode="wait" initial={false}>
        {step === "form" ? (
          <motion.div key="form" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.25, ease: EASE }} className="space-y-5">
            {error && <ErrorNote error={error} />}
            <Field label="Name" htmlFor="key-name">
              <input id="key-name" data-autofocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void create(); }} placeholder="e.g. Production CMS" className={inputCls} />
            </Field>
            <div>
              <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Environment</span>
              <Segmented label="Environment" value={env} onChange={setEnv} options={[{ value: "live", label: <><span className="size-1.5 rounded-full bg-human" />Live</> }, { value: "test", label: <><span className="size-1.5 rounded-full bg-mixed" />Test</> }]} />
              <p className="mt-1.5 text-[12px] text-muted">{env === "test" ? "Test keys return simulated results for integration testing, are never billed and load no models." : "Live keys use your plan’s words, then pay as you go if you turned it on."}</p>
            </div>
            <fieldset>
              <legend className="mb-2 text-[12.5px] font-medium text-ink-2">Permissions</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {SCOPES.map((sc) => {
                  const on = scopes.includes(sc.id);
                  return (
                    <label key={sc.id} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl p-3 transition-all", on ? "bg-accent-soft/50 ring-1 ring-inset ring-accent/30" : "hairline hover:bg-bg-subtle")}>
                      <input type="checkbox" checked={on} onChange={() => setScopes((xs) => (on ? xs.filter((x) => x !== sc.id) : [...xs, sc.id]))} className="mt-0.5 size-4 accent-[var(--accent)]" />
                      <span>
                        <span className="block text-[13.5px] font-medium text-ink">{sc.label}</span>
                        <span className="block font-mono text-[11.5px] text-muted">{sc.desc}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {!scopes.length && <p className="mt-2 text-[12px] text-[#c2381b]">Pick at least one permission.</p>}
            </fieldset>
          </motion.div>
        ) : (
          <motion.div key="reveal" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.3, ease: EASE }} className="space-y-4">
            <SecretReveal secret={secret} />
            <div className="flex items-start gap-3 rounded-2xl bg-[#fff8eb] p-3.5 text-[12.5px] leading-relaxed text-[#7a4f00] ring-1 ring-inset ring-mixed/25">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
              <p>Store this in a secrets manager or your server’s environment (e.g. <code className="font-mono">API_KEY</code>). If you lose it, revoke it and create a new one. Never commit it to source control.</p>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-ink-2">
              <input type="checkbox" checked={stored} onChange={(e) => setStored(e.target.checked)} className="size-4 accent-[var(--accent)]" />
              I’ve stored this key somewhere safe
            </label>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}

/** Scrambles in, then settles on the real secret. */
function SecretReveal({ secret }: { secret: string }) {
  const [shown, setShown] = useState(secret.replace(/./g, "•"));
  const { copied, copy } = useCopy();
  useEffect(() => {
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    let frame = 0;
    const t = setInterval(() => {
      frame += 1;
      const settled = Math.floor(frame * 1.6);
      setShown(secret.split("").map((c, i) => (i < settled || i < 8 ? c : abc[(i * 7 + frame * 13) % abc.length])).join(""));
      if (settled >= secret.length) clearInterval(t);
    }, 24);
    return () => clearInterval(t);
  }, [secret]);
  return (
    <div className="overflow-hidden rounded-2xl bg-[#0d1117] ring-1 ring-white/10">
      <div className="flex items-center justify-between border-b border-white/[.08] py-1.5 pl-4 pr-1.5">
        <span className="text-[12px] font-medium text-night-muted">Secret key</span>
        <button type="button" onClick={() => copy(secret)} className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors", copied ? "bg-human/20 text-[#4ade80]" : "bg-white/10 text-white hover:bg-white/15")}>
          {copied ? <><Check className="size-3.5" strokeWidth={2.5} />Copied</> : "Copy key"}
        </button>
      </div>
      <p className="break-all px-4 py-4 font-mono text-[13.5px] leading-relaxed text-[#e6edf3]" aria-label="Your new secret key">{shown}</p>
    </div>
  );
}
