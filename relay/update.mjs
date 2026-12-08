import fs from "node:fs";

const BASE = "https://raw.githubusercontent.com/YbwSolo/Solo-HUB/main/relay/";
const FILES = ["server.mjs", "social.mjs", "src/room-core.js", "update.mjs"];
try {
  const fresh = [];
  for (const file of FILES) {
    const res = await fetch(`${BASE}${file}?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`${res.status} ${file}`);
    fresh.push([file, await res.text()]);
  }
  for (const [file, text] of fresh) fs.writeFileSync(new URL(`./${file}`, import.meta.url), text);
  console.log("Relay files are up to date.");
} catch (error) {
  console.log("Could not check for a newer relay, starting the one already here.", String(error.message ?? error));
}
