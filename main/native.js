// Native games: packages downloaded from this hub's own GitHub releases, checked against a hash,
// unpacked into the user's data folder and started as ordinary programs. No Electron in here, so
// the same code runs in tests and in CI.
import path from "node:path";
import fs from "node:fs";
import fsp from "node:fs/promises";
import crypto from "node:crypto";
import zlib from "node:zlib";
import dgram from "node:dgram";
import { spawn } from "node:child_process";
import { Readable } from "node:stream";

const MARK = ".solo-native.json";
const MAX_PACKAGE = 3 * 1024 * 1024 * 1024;
const MAX_ENTRIES = 60000;

/** The package for this computer, or null. Only packages in the hub's own releases are accepted. */
export function nativePackage(meta, repo, platform = process.platform, arch = process.arch) {
  const native = meta?.native;
  // A package for this exact kind of computer ("darwin-arm64") wins over one for the whole platform ("win32").
  const pack = native?.[`${platform}-${arch}`] ?? native?.[platform];
  if (!native || !pack || typeof pack.url !== "string" || !/^[a-f0-9]{64}$/.test(pack.sha256 ?? "")) return null;
  const allowed = String(process.env.SOLO_NATIVE_BASE || `https://github.com/${repo}/releases/download/`);
  if (!repo && !process.env.SOLO_NATIVE_BASE) return null;
  if (!pack.url.toLowerCase().startsWith(allowed.toLowerCase())) return null;
  const exe = String(pack.exe ?? "");
  if (!exe || exe.includes("..") || path.isAbsolute(exe) || /^[\\/]/.test(exe)) return null;
  const size = Number(pack.size) || 0;
  if (size <= 0 || size > MAX_PACKAGE) return null;
  const list = (value) => (Array.isArray(value) ? value.filter((v) => typeof v === "string" && v.length < 200).slice(0, 24) : []);
  return {
    version: String(native.version ?? "1").slice(0, 40),
    url: pack.url,
    sha256: pack.sha256,
    size,
    exe,
    args: list(native.args),
    joinArgs: list(native.joinArgs),
    hostArgs: list(native.hostArgs),
    keep: list(native.keep).filter((rel) => !rel.includes("..") && !path.isAbsolute(rel) && !/^[\\/]/.test(rel)),
    tunnel: native.tunnel === "netquake" ? "netquake" : "quakeworld",
    hostPort: Number(native.hostPort) > 1023 && Number(native.hostPort) < 65536 ? Number(native.hostPort) : 0,
    hostHelp: String(native.hostHelp ?? "").slice(0, 160),
  };
}

export async function installedNative(dir) {
  try {
    return JSON.parse(await fsp.readFile(path.join(dir, MARK), "utf8"));
  } catch {
    return null;
  }
}

async function download(url, target, { sha256, size, onProgress, signal }) {
  const res = await fetch(url, { signal, redirect: "follow" });
  if (res.status === 404) throw new Error("This game's download is not online yet. Try again a bit later.");
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}).`);
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(target);
  let got = 0;
  let last = 0;
  try {
    for await (const chunk of Readable.fromWeb(res.body)) {
      got += chunk.length;
      if (got > size + 1024) throw new Error("The download is larger than expected.");
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((resolve) => out.once("drain", resolve));
      if (Date.now() - last > 250) {
        last = Date.now();
        onProgress?.({ phase: "download", done: got, total: size });
      }
    }
  } finally {
    await new Promise((resolve) => out.end(resolve));
  }
  if (hash.digest("hex") !== sha256) throw new Error("The download did not match its checksum, so it was thrown away.");
}

/** Unpack a zip (stored or deflate entries, no zip64) into dir. Refuses anything that would land outside it. */
export async function unzip(file, dir, onProgress) {
  const handle = await fsp.open(file, "r");
  try {
    const { size } = await handle.stat();
    const tailSize = Math.min(size, 65557);
    const tail = Buffer.alloc(tailSize);
    await handle.read(tail, 0, tailSize, size - tailSize);
    let at = -1;
    for (let i = tailSize - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        at = i;
        break;
      }
    }
    if (at < 0) throw new Error("Not a zip file.");
    const count = tail.readUInt16LE(at + 10);
    const cdSize = tail.readUInt32LE(at + 12);
    const cdStart = tail.readUInt32LE(at + 16);
    if (count === 0xffff || cdStart === 0xffffffff) throw new Error("This zip is too large to unpack.");
    if (count > MAX_ENTRIES) throw new Error("This zip has too many files.");
    const cd = Buffer.alloc(cdSize);
    await handle.read(cd, 0, cdSize, cdStart);
    const root = path.resolve(dir);
    let p = 0;
    let written = 0;
    for (let n = 0; n < count; n++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error("The zip is damaged.");
      const flags = cd.readUInt16LE(p + 8);
      const method = cd.readUInt16LE(p + 10);
      const packed = cd.readUInt32LE(p + 20);
      const unpacked = cd.readUInt32LE(p + 24);
      const nameLength = cd.readUInt16LE(p + 28);
      const extraLength = cd.readUInt16LE(p + 30);
      const commentLength = cd.readUInt16LE(p + 32);
      const attrs = cd.readUInt32LE(p + 38);
      const local = cd.readUInt32LE(p + 42);
      const name = cd.toString("utf8", p + 46, p + 46 + nameLength).replace(/\\/g, "/");
      p += 46 + nameLength + extraLength + commentLength;
      if (flags & 1) throw new Error("The zip is encrypted.");
      const target = path.resolve(root, name);
      if (target !== root && !target.startsWith(root + path.sep)) throw new Error("The zip has a file outside its folder.");
      if (name.endsWith("/")) {
        await fsp.mkdir(target, { recursive: true });
        continue;
      }
      if (((attrs >>> 16) & 0o170000) === 0o120000) continue;
      const head = Buffer.alloc(30);
      await handle.read(head, 0, 30, local);
      if (head.readUInt32LE(0) !== 0x04034b50) throw new Error("The zip is damaged.");
      const dataStart = local + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
      const raw = Buffer.alloc(packed);
      if (packed) await handle.read(raw, 0, packed, dataStart);
      let data;
      if (method === 0) data = raw;
      else if (method === 8) data = await new Promise((resolve, reject) => zlib.inflateRaw(raw, { maxOutputLength: Math.max(unpacked, 1) + 64 }, (error, result) => (error ? reject(error) : resolve(result))));
      else throw new Error("The zip uses a packing method this hub cannot read.");
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await fsp.writeFile(target, data, { mode: (attrs >>> 16) & 0o111 ? 0o755 : 0o644 });
      written += data.length;
      if (n % 25 === 0) onProgress?.({ phase: "unpack", done: n + 1, total: count });
    }
    onProgress?.({ phase: "unpack", done: count, total: count });
    return { files: count, bytes: written };
  } finally {
    await handle.close();
  }
}

/** Download, check and unpack a package into dir. Leaves any working copy alone until the new one is whole. */
export async function installNative(pack, dir, { onProgress, signal } = {}) {
  const zip = `${dir}.download`;
  const tmp = `${dir}.tmp`;
  await fsp.mkdir(path.dirname(dir), { recursive: true });
  await fsp.rm(tmp, { recursive: true, force: true });
  try {
    await download(pack.url, zip, { sha256: pack.sha256, size: pack.size, onProgress, signal });
    await unzip(zip, tmp, onProgress);
    if (!fs.existsSync(path.join(tmp, pack.exe))) throw new Error("The package does not contain the game it promised.");
    // Keep the player's own files (settings, saves, extra maps) from the copy being replaced.
    const old = await installedNative(dir);
    if (old) {
      await keepUserFiles(dir, tmp);
      // Files the game rewrites itself, such as its settings, stay as the player left them.
      for (const rel of pack.keep ?? []) {
        if (fs.existsSync(path.join(dir, rel))) await fsp.copyFile(path.join(dir, rel), path.join(tmp, rel)).catch(() => {});
      }
    }
    await fsp.writeFile(path.join(tmp, MARK), JSON.stringify({ version: pack.version, sha256: pack.sha256, at: Date.now() }));
    await fsp.rm(dir, { recursive: true, force: true });
    await fsp.rename(tmp, dir);
  } finally {
    await fsp.rm(zip, { force: true });
    await fsp.rm(tmp, { recursive: true, force: true });
  }
}

async function keepUserFiles(from, to, rel = "") {
  for (const entry of await fsp.readdir(path.join(from, rel), { withFileTypes: true })) {
    const sub = rel ? path.join(rel, entry.name) : entry.name;
    if (entry.name === MARK) continue;
    const target = path.join(to, sub);
    if (entry.isDirectory()) {
      await keepUserFiles(from, to, sub);
    } else if (entry.isFile() && !fs.existsSync(target)) {
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await fsp.copyFile(path.join(from, sub), target);
    }
  }
}

export function launchNative(pack, dir, { name = "", port = 0, join = false, host = false } = {}) {
  const exe = path.join(dir, pack.exe);
  const fill = (text) => text.replaceAll("{name}", name.replace(/[^\w .-]/g, "").slice(0, 24) || "Player").replaceAll("{port}", String(port));
  const args = [...(host && !join ? pack.hostArgs ?? [] : []), ...pack.args, ...(join ? pack.joinArgs : [])].map(fill);
  if (process.platform !== "win32") fs.chmodSync(exe, 0o755);
  return spawn(exe, args, { cwd: path.dirname(exe), stdio: "ignore", windowsHide: false });
}

const QUERY = Buffer.concat([Buffer.from([255, 255, 255, 255]), Buffer.from("status\n")]);
// NetQuake: a control packet asking the server for its info, and the replies that matter here.
const NQ_INFO = Buffer.concat([Buffer.from([0x80, 0, 0, 12, 0x02]), Buffer.from("QUAKE\0"), Buffer.from([3])]);
const nqControl = (data) => data.length >= 5 && (data[0] & 0x80) !== 0;
const NQ_ACCEPT = 0x81;
const NQ_SERVER_INFO = 0x83;

function nqInfo(data) {
  if (!nqControl(data) || data[4] !== NQ_SERVER_INFO) return null;
  const parts = [];
  let at = 5;
  for (let n = 0; n < 3; n++) {
    const end = data.indexOf(0, at);
    if (end < 0) return null;
    parts.push(data.toString("latin1", at, end));
    at = end + 1;
  }
  return { map: parts[2].replace(/[^\w -]/g, "").slice(0, 24), players: data[at] ?? 0, max: data[at + 1] ?? 0 };
}

/**
 * The hosting side of a game tunnel. Watches for the game's own server on a local UDP port, and
 * gives every party seat its own local socket so the server sees each friend as a separate player.
 *
 * protocol "netquake": the server answers a join on its main port with a new port for that player.
 * Control packets keep going to the main port, everything else goes to the player's own port.
 */
export function createTunnelHost({ port, protocol = "quakeworld", send, onUp }) {
  const nq = protocol === "netquake";
  const seats = new Map();
  const probe = dgram.createSocket("udp4");
  let up = false;
  let misses = 0;
  let closed = false;
  let last = "";
  probe.on("error", () => {});
  probe.on("message", (data) => {
    const info = nq ? nqInfo(data) : {};
    // A NetQuake host answers from its menu too; it only counts once a map is running.
    if (!info || (nq && !info.map)) return;
    misses = 0;
    const text = JSON.stringify(info);
    if (!up || text !== last) {
      up = true;
      last = text;
      onUp?.(true, info);
    }
  });
  const timer = setInterval(() => {
    if (++misses > 4 && up) {
      up = false;
      onUp?.(false, {});
    }
    probe.send(nq ? NQ_INFO : QUERY, port, "127.0.0.1", () => {});
  }, 1500);
  return {
    get up() {
      return up;
    },
    packet(seat, data) {
      if (closed) return;
      let entry = seats.get(seat);
      if (!entry) {
        const socket = dgram.createSocket("udp4");
        entry = { socket, dataPort: 0 };
        socket.on("error", () => {});
        socket.on("message", (reply) => {
          if (nq && nqControl(reply) && reply[4] === NQ_ACCEPT && reply.length >= 9) entry.dataPort = reply.readUInt32LE(5) & 0xffff;
          send(seat, reply);
        });
        seats.set(seat, entry);
      }
      const target = nq && entry.dataPort && !nqControl(data) ? entry.dataPort : port;
      entry.socket.send(data, target, "127.0.0.1", () => {});
    },
    drop(seat) {
      seats.get(seat)?.socket.close();
      seats.delete(seat);
    },
    close() {
      closed = true;
      clearInterval(timer);
      probe.close();
      for (const entry of seats.values()) entry.socket.close();
      seats.clear();
    },
  };
}

/** The joining side: a local UDP port the game connects to, carried to the host through the party. */
export async function createTunnelGuest({ protocol = "quakeworld", send }) {
  const nq = protocol === "netquake";
  const socket = dgram.createSocket("udp4");
  let peer = null;
  socket.on("error", () => {});
  socket.on("message", (data, from) => {
    peer = from;
    send(data);
  });
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.bind(0, "127.0.0.1", resolve);
  });
  const port = socket.address().port;
  return {
    port,
    packet(data) {
      if (!peer) return;
      // The host's server hands out a port on the host's computer. The game here must keep talking to this tunnel.
      if (nq && nqControl(data) && data[4] === NQ_ACCEPT && data.length >= 9) {
        data = Buffer.from(data);
        data.writeUInt32LE(port, 5);
      }
      socket.send(data, peer.port, peer.address, () => {});
    },
    close() {
      socket.close();
    },
  };
}
