import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);
import fs from "node:fs";
import { startForwarder } from "../main/forwarder.js";

const upstreamTest = process.argv[2] || "/home/claude/src_zombies/zombies-coop-main/test/relay.test.mjs";
const relay = spawn("node", ["relay/server.mjs"], { env: { ...process.env, PORT: "8793" }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));
const fwd = await startForwarder("ws://127.0.0.1:8793", "https://vel.gg");
try {
  const health = await (await fetch(`${fwd.url}/health`, { headers: { origin: "https://vel.gg" } })).json();
  assert.equal(health.zombies, true);
  const usage = await fetch(`${fwd.url}/usage`, { headers: { origin: "https://vel.gg" } });
  assert.equal(usage.headers.get("access-control-allow-origin"), "https://vel.gg");
  assert.equal((await usage.json()).fraction, 0);
  if (fs.existsSync(upstreamTest)) console.log((await run("node", [upstreamTest, fwd.url])).stdout.trim().split("\n").slice(-2).join(" | "));
  console.log((await run("node", ["test/relay.test.mjs", fwd.url.replace("http", "ws")])).stdout.trim());
  console.log("forwarder ok");
} finally {
  fwd.close();
  relay.kill();
}
process.exit(0);
