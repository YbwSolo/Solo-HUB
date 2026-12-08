import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const UPSTREAM = "https://raw.githubusercontent.com/AllanLotta/bo1-zombies-coop/main/";

async function grab(from, to) {
  const res = await fetch(UPSTREAM + from);
  if (!res.ok) throw new Error(`${res.status} ${from}`);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, Buffer.from(await res.arrayBuffer()));
  console.log("fetched", from);
}

const what = process.argv[2] ?? "all";
if (what === "all" || what === "addon") await grab("extension/coop.js", path.join(root, "addons", "zombies", "coop.js"));
if (what === "all" || what === "relay") {
  for (const file of ["index.js", "room.js", "usage.js", "http.js", "protocol.js"]) await grab(`relay/src/${file}`, path.join(root, "relay", "src", "bo1", file));
}
