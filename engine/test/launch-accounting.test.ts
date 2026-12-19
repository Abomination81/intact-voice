import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as db from '../src/db.ts';
import { handleStripeEvent, priceEnvName } from '../src/billing.ts';
import { newUser, deleteUser, givePlan, giveAppPlan, spendTo, spendAppTo } from './helpers.ts';
const users: string[] = [];
before(async () => {
  await db.sql`select words_processed from jobs limit 1`; // Required: this suite must never silently skip.
  for (const plan of ['api-basic','api-pro','app-basic','app-pro'] as const)
    process.env[priceEnvName(plan, 'monthly')] = `price_${plan}`;
});
after(async () => { for (const u of users) await deleteUser(u); await db.sql.end(); });
async function workspace() { const u = await newUser('launch-accounting'); users.push(u); return db.ensureWorkspace(u); }
for (const product of ['api','app'] as const) test(`${product}: exhausted allowance upgrades immediately once, payment failure and repeated switches grant nothing`, async () => {
  const ws = await workspace(); const sub = 'sub_' + randomUUID();
  if (product === 'api') { await givePlan(ws.id, 'api-basic', 'monthly', { subscription: sub }); await spendTo(ws.id, 0); }
  else { await giveAppPlan(ws.id, 'app-basic', 'monthly', { subscription: sub }); await spendAppTo(ws.id, 0); }
  const left = async () => product === 'api' ? (await db.balance(ws.id)).plan_words : (await db.appAllowance(ws.id)).left;
  const event = (tier: string, status = 'active') => ({ id: 'evt_' + randomUUID(), type: 'customer.subscription.updated', data: { object: {
    id: sub, status, metadata: { workspace_id: ws.id, product }, items: { data: [{ price: { id: `price_${product}-${tier}` } }] }
  } } });
  await handleStripeEvent(event('pro', 'past_due'));
  assert.equal(await left(), 0, 'unpaid upgrade adds no words');
  const upgrade = event('pro');
  await Promise.all([handleStripeEvent(upgrade), handleStripeEvent(upgrade), handleStripeEvent(event('pro'))]);
  const extra = product === 'api' ? 400000 : 10000;
  assert.equal(await left(), extra, 'exhausted Basic gets precisely the Pro allowance difference');
  await handleStripeEvent(event('basic'));
  await handleStripeEvent(event('pro'));
  assert.equal(await left(), extra, 'switching down and back cannot replenish spent words');
  const job = 'job_upgrade_' + randomUUID();
  assert.equal(product === 'api' ? await db.reserveCredits(ws.id, 100, job) : await db.reserveAppCredits(ws.id, 100, job), true,
    'work resumes after the upgrade');
  if (product === 'api') await db.settleCredits(ws.id, job, 100); else await db.settleAppCredits(ws.id, job, 100);
  assert.equal(await left(), extra - 100);
});
for (const ordering of ['log-first','finish-first','concurrent'] as const) test(`usage receipt survives result deletion (${ordering})`, async () => {
  const ws = await workspace(); await givePlan(ws.id, 'api-basic');
  const id = db.id('job');
  await db.createJob({ id, workspace_id: ws.id, key_id: null, env: 'live', type: 'detection', request: { text: 'synthetic' }, credits_reserved: 0 });
  const job = (await db.claimJob({ jobId: id, anyTime: true }))!;
  const end = async () => {
    await db.completeJob(db.fenceOf(job), { status: 'succeeded', result: { synthetic: true }, error: null, billed: 0, words: 101 }, () => null);
    await db.deleteJobResult(id, 'fetched');
  };
  const log = () => db.logRequest({ id: 'req_' + id.slice(4), workspace_id: ws.id, key_id: null, env: 'live', method: 'POST', path: '/v1/detect', endpoint: 'detect', status: 202, words_billed: 0, duration_ms: 1, job_id: id, error_code: null });
  if (ordering === 'log-first') { await log(); await end(); }
  else if (ordering === 'finish-first') { await end(); await log(); }
  else await Promise.all([log(), end()]);
  const row = await db.getRequest(ws.id, 'req_' + id.slice(4));
  assert.equal(row?.words_billed, 101);
  assert.equal(row?.job_status, 'succeeded');
  assert.equal((await db.getJob(ws.id, id))?.result, null);
  const today = new Date().toISOString().slice(0, 10);
  const usage = await db.usage(ws.id, today, today, 'endpoint');
  assert.equal(usage[0]?.words, 101);
  assert.equal(usage[0]?.allowance_words, 21, 'detection rounds allowance once per request');
});
