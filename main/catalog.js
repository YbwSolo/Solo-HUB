import path from "node:path";
import fs from "node:fs";
import fsp from "node:fs/promises";

const ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
const MAX_BYTES = 80 * 1024 * 1024;

async function getJson(url) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const bundledHashes = new Map();
const safeRel = (rel) => typeof rel === "string" && rel.length < 200 && !rel.startsWith("/") && !rel.split(/[\\/]/).some((part) => part === ".." || part === "" || part.startsWith("."));

export async function syncCatalog({ base, builtinDir, onlineDir, hashDir }) {
  const [config, index] = await Promise.all([getJson(`${base}hub.json`).catch(() => ({})), getJson(`${base}games/index.json`)]);
  let changed = false;
  const wanted = new Set();
  for (const game of [...(Array.isArray(index.games) ? index.games : []), ...(Array.isArray(index.more) ? index.more : []), ...(Array.isArray(index.native) ? index.native : [])]) {
    if (!game || !ID.test(game.id) || !/^[a-f0-9]{16}$/.test(game.hash) || !Array.isArray(game.files) || !game.files.every(safeRel)) continue;
    const dir = path.join(onlineDir, game.id);
    const bundled = path.join(builtinDir, game.id);
    if (fs.existsSync(bundled) && !bundledHashes.has(bundled)) bundledHashes.set(bundled, await hashDir(bundled));
    if (bundledHashes.get(bundled) === game.hash) {
      if (fs.existsSync(dir)) {
        await fsp.rm(dir, { recursive: true, force: true });
        changed = true;
      }
      continue;
    }
    wanted.add(game.id);
    let have = "";
    try {
      have = (await fsp.readFile(path.join(dir, ".solo-hash"), "utf8")).trim();
    } catch {}
    if (have === game.hash) continue;
    const tmp = `${dir}.tmp`;
    await fsp.rm(tmp, { recursive: true, force: true });
    try {
      let total = 0;
      const queue = [...game.files];
      const worker = async () => {
        for (let rel = queue.shift(); rel !== undefined; rel = queue.shift()) {
          const res = await fetch(`${base}games/${game.id}/${rel.split("/").map(encodeURIComponent).join("/")}`, { cache: "no-store", signal: AbortSignal.timeout(60000) });
          if (!res.ok) throw new Error(`${res.status} ${rel}`);
          const data = Buffer.from(await res.arrayBuffer());
          total += data.length;
          if (total > MAX_BYTES) throw new Error("too big");
          const target = path.join(tmp, rel);
          await fsp.mkdir(path.dirname(target), { recursive: true });
          await fsp.writeFile(target, data);
        }
      };
      const results = await Promise.allSettled(Array.from({ length: 6 }, worker));
      const failed = results.find((r) => r.status === "rejected");
      if (failed) {
        queue.length = 0;
        throw failed.reason;
      }
      if ((await hashDir(tmp)) !== game.hash) throw new Error("hash mismatch");
      await fsp.writeFile(path.join(tmp, ".solo-hash"), game.hash);
      await fsp.rm(dir, { recursive: true, force: true });
      await fsp.rename(tmp, dir);
      changed = true;
    } catch (error) {
      await fsp.rm(tmp, { recursive: true, force: true });
      console.error("[catalog]", game.id, String(error?.message ?? error));
    }
  }
  for (const entry of await fsp.readdir(onlineDir, { withFileTypes: true })) {
    if (entry.isDirectory() && !wanted.has(entry.name)) {
      await fsp.rm(path.join(onlineDir, entry.name), { recursive: true, force: true });
      changed = true;
    }
  }
  return { changed, config: config && typeof config === "object" ? config : {} };
}
