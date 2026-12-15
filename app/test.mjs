import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn("node", ["index.mjs"], {
    env: { ...process.env, PORT: String(PORT), APP_VERSION: "test" },
    stdio: "ignore",
  });
  for (let i = 0; i < 30; i++) {
    try {
      await fetch(`${BASE}/health`);
      return;
    } catch {
      await sleep(100);
    }
  }
  throw new Error("Le serveur n'a pas démarré");
});

after(() => server?.kill());

test("GET /health répond status ok", async () => {
  const res = await fetch(`${BASE}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "ok", version: "test" });
});

test("GET / renvoie le nom et la version de l'app", async () => {
  const body = await (await fetch(`${BASE}/`)).json();
  assert.equal(body.app, "cicd-demo");
  assert.equal(body.version, "test");
});
