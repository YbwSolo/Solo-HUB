import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = process.argv[2] ? path.resolve(process.argv[2]) : path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const gamesDir = path.join(root, "games");

function walk(dir, prefix = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name), rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out.sort();
}

const games = [];
for (const entry of fs.readdirSync(gamesDir, { withFileTypes: true })) {
  if (!entry.isDirectory() || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(entry.name)) continue;
  const dir = path.join(gamesDir, entry.name);
  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(path.join(dir, "game.json"), "utf8"));
  } catch {
    console.error(`skipped ${entry.name}: no valid game.json`);
    continue;
  }
  const files = walk(dir);
  const hash = crypto.createHash("sha1");
  for (const rel of files) {
    hash.update(rel + "\0");
    hash.update(fs.readFileSync(path.join(dir, rel)));
  }
  games.push({ id: entry.name, name: meta.name, version: meta.version ?? "1.0.0", order: meta.order ?? 500, hash: hash.digest("hex").slice(0, 16), files, window: Boolean(meta.window), native: Boolean(meta.native) });
}
games.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
// Games that open in their own window need Solo Hub 1.0.6 or newer. They go in "more", which older hubs do not read.
// Games that install as real programs need 1.0.7 or newer and go in "native".
const strip = ({ window, native, ...game }) => game;
const next =
  JSON.stringify(
    {
      v: 1,
      games: games.filter((g) => !g.window && !g.native).map(strip),
      more: games.filter((g) => g.window && !g.native).map(strip),
      native: games.filter((g) => g.native).map(strip),
    },
    null,
    2,
  ) + "\n";
const target = path.join(gamesDir, "index.json");
const before = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
if (before !== next) fs.writeFileSync(target, next);
console.log(`${games.length} games indexed${before === next ? " (no change)" : ""}`);
