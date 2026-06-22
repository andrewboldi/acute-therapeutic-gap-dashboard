import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { cached, fetchJson } from "./cache";

const resp = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

test("fetchJson returns ok on success", async () => {
  const fake = vi.fn(async () => resp({ a: 1 }));
  const r = await fetchJson("http://x", { fetchImpl: fake as unknown as typeof fetch });
  expect(r).toEqual({ ok: true, data: { a: 1 } });
});

test("fetchJson never throws; returns ok:false after retries", async () => {
  const fake = vi.fn(async () => {
    throw new Error("network down");
  });
  const r = await fetchJson("http://x", {
    retries: 1,
    backoffMs: 1,
    fetchImpl: fake as unknown as typeof fetch,
  });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.reason).toMatch(/network down/);
  expect(fake).toHaveBeenCalledTimes(2); // initial + 1 retry
});

test("fetchJson treats non-2xx as failure (flag, not guess)", async () => {
  const fake = vi.fn(async () => resp("nope", 500));
  const r = await fetchJson("http://x", {
    retries: 0,
    fetchImpl: fake as unknown as typeof fetch,
  });
  expect(r.ok).toBe(false);
});

test("cached runs fn once within ttl", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cache-"));
  const fn = vi.fn(async () => ({ v: 42 }));
  const a = await cached("k", 1, fn, dir);
  const b = await cached("k", 1, fn, dir);
  expect(a).toEqual({ v: 42 });
  expect(b).toEqual({ v: 42 });
  expect(fn).toHaveBeenCalledTimes(1);
});
