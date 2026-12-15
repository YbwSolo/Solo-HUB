import fs from "node:fs";

const BASE = "https://raw.githubusercontent.com/YbwSolo/Solo-HUB/main/relay/";
const FILES = ["server.mjs", "social.mjs", "src/room-core.js", "maps.mjs", "maps-clean.mjs", "update.mjs", "always-on.ps1", "relay-service.bat"];
try {
  const fresh = [];
  for (const file of FILES) {
    const res = await fetch(`${BASE}${file}?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`${res.status} ${file}`);
    fresh.push([file, await res.text()]);
  }
  for (const [file, text] of fresh) {
    const target = new URL(`./${file}`, import.meta.url);
    // Only touch files that changed: one of them is the script that is running this.
    if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== text) fs.writeFileSync(target, text);
  }
  console.log("Relay files are up to date.");
} catch (error) {
  console.log("Could not check for a newer relay, starting the one already here.", String(error.message ?? error));
}
