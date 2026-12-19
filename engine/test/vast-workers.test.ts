import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { config } from "../src/config.ts";
import { assertWorkersAvailable, workerHealth } from "../src/workers/availability.ts";

test("Vast health stays passive; concurrent jobs share explicit capacity preparation", async () => {
  const seen: string[] = [];
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const server = createServer(async (req, res) => {
    seen.push(`${req.method} ${req.url}`);
    res.setHeader("content-type", "application/json");
    if (req.url?.endsWith("/prepare")) { await blocked; res.end('{"ok":true}'); }
    else res.writeHead(503).end('{"ok":false}');
  }).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const original = { gpuProvider: config.gpuProvider, detect: { ...config.detect }, humanize: { ...config.humanize } };
  config.gpuProvider = "vast";
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  config.detect.url = base + "/detect"; config.humanize.url = base + "/humanize";
  config.detect.spawn = config.humanize.spawn = false;
  try {
    // workerHealth() now also carries the pool status: the legacy Vast endpoint is the gateway, scaled to zero ("cold").
    const health = await workerHealth();
    assert.deepEqual({ detect: health.detect, humanize: health.humanize }, { detect: false, humanize: false });
    assert.deepEqual(health.pool.map(p => [p.provider, p.state]), [["vast-gateway", "cold"]]);
    assert.deepEqual(seen.sort(), ["GET /detect/health", "GET /humanize/health"]);
    const jobs = Promise.all([assertWorkersAvailable("rewrite"), assertWorkersAvailable("detection")]);
    release(); await jobs;
    assert.equal(seen.filter(s => s === "POST /detect/prepare").length, 1);
    await assertWorkersAvailable("rewrite");
    assert.equal(seen.filter(s => s === "POST /detect/prepare").length, 2);
  } finally {
    Object.assign(config, { gpuProvider: original.gpuProvider });
    Object.assign(config.detect, original.detect); Object.assign(config.humanize, original.humanize);
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
