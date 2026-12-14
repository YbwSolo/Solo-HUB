import { app, BrowserWindow, ipcMain, protocol, shell, dialog, clipboard, session } from "electron";
import path from "node:path";
import fs from "node:fs";
import fsp from "node:fs/promises";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import updater from "electron-updater";
import { macAssets, canSwap, stage, swapAndRelaunch } from "./mac-update.js";
import { LanRelay } from "./lan-relay.js";
import { syncCatalog } from "./catalog.js";
import { nativePackage, installedNative, installNative, launchNative, createTunnelHost, createTunnelGuest } from "./native.js";
import { ZOMBIES_HOME, zombiesAddon, createZombiesHost, prepareZombiesChild, runZombiesChild } from "./zombies.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const arg = (name) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : "";
};
const profile = arg("profile").replace(/[^a-z0-9]/gi, "").slice(0, 16);
const joinArg = arg("join");
const zChild = process.argv.includes("--zombies-child");
const zConfig = zChild ? prepareZombiesChild() : null;
let baked = {};
try {
  baked = JSON.parse(fs.readFileSync(path.join(root, "hub.config.json"), "utf8"));
} catch {}
const CATALOG_BASE = process.env.SOLO_CATALOG_URL || (baked.repo ? `https://raw.githubusercontent.com/${baked.repo}/${baked.branch || "main"}/` : "");
let live = {};
let pendingUpdate = "";

if (zChild) {
} else if (process.env.SOLO_USER_DATA) app.setPath("userData", process.env.SOLO_USER_DATA);
else if (profile) app.setPath("userData", path.join(app.getPath("userData"), "profiles", profile));

if (!zChild && !profile && !process.env.SOLO_USER_DATA && !app.requestSingleInstanceLock()) app.quit();

protocol.registerSchemesAsPrivileged([
  { scheme: "solohub", privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: "sologame", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".glb": "model/gltf-binary",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".m4a": "audio/mp4",
  ".flac": "audio/flac",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".md": "text/plain; charset=utf-8",
};

async function serve(base, rel, range = "") {
  const target = path.normalize(path.join(base, decodeURIComponent(rel)));
  if (target !== base && !target.startsWith(base + path.sep)) return new Response("no", { status: 403 });
  try {
    const stat = await fsp.stat(target);
    const file = stat.isDirectory() ? path.join(target, "index.html") : target;
    const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
    const size = stat.isDirectory() ? (await fsp.stat(file)).size : stat.size;
    const wanted = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (wanted && (wanted[1] || wanted[2]) && size > 0) {
      let start = wanted[1] ? Number(wanted[1]) : Math.max(0, size - Number(wanted[2]));
      let end = wanted[1] && wanted[2] ? Math.min(Number(wanted[2]), size - 1) : size - 1;
      if (start >= size || start > end) return new Response("", { status: 416, headers: { "content-range": `bytes */${size}` } });
      const handle = await fsp.open(file, "r");
      try {
        const chunk = Buffer.alloc(end - start + 1);
        await handle.read(chunk, 0, chunk.length, start);
        return new Response(chunk, {
          status: 206,
          headers: { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": String(chunk.length), "cache-control": "no-store" },
        });
      } finally {
        await handle.close();
      }
    }
    const body = await fsp.readFile(file);
    return new Response(body, {
      headers: { "content-type": type, "accept-ranges": "bytes", "content-length": String(body.length), "cache-control": "no-store" },
    });
  } catch {
    return new Response("not found", { status: 404 });
  }
}

let dirs = null;
function paths() {
  if (dirs) return dirs;
  const mine = process.env.SOLO_GAMES_DIR || path.join(app.getPath("documents"), "Solo Hub", "My Games");
  dirs = {
    builtin: path.join(root, "games"),
    templates: path.join(root, "templates"),
    mine,
    shared: path.join(app.getPath("userData"), "shared"),
    online: path.join(app.getPath("userData"), "online"),
    native: path.join(app.getPath("userData"), "native"),
    settings: path.join(app.getPath("userData"), "settings.json"),
  };
  fs.mkdirSync(dirs.mine, { recursive: true });
  fs.mkdirSync(dirs.shared, { recursive: true });
  fs.mkdirSync(dirs.online, { recursive: true });
  return dirs;
}

let settings = null;
function loadSettings() {
  if (settings) return settings;
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(paths().settings, "utf8"));
  } catch {}
  settings = {
    name: profile ? `Tester ${profile.replace(/\D/g, "") || 2}` : "",
    color: profile ? 1 : 0,
    relay: "",
    lanPort: 7777,
    uid: crypto.randomBytes(8).toString("hex"),
    ...saved,
  };
  return settings;
}
function saveSettings(patch) {
  settings = { ...loadSettings(), ...patch };
  fs.writeFileSync(paths().settings, JSON.stringify(settings, null, 2));
  return settings;
}

const slug = (text) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

const SKIP = new Set(["node_modules", ".git"]);
async function walk(dir, prefix = "") {
  const out = [];
  for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || SKIP.has(entry.name)) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...(await walk(path.join(dir, entry.name), rel)));
    else if (entry.isFile()) out.push(rel);
  }
  return out.sort();
}

async function hashDir(dir) {
  const hash = crypto.createHash("sha1");
  for (const rel of await walk(dir)) {
    hash.update(rel + "\0");
    hash.update(await fsp.readFile(path.join(dir, rel)));
  }
  return hash.digest("hex").slice(0, 16);
}

async function readGame(source, folder, dir) {
  let meta;
  try {
    meta = JSON.parse(await fsp.readFile(path.join(dir, "game.json"), "utf8"));
  } catch {
    return null;
  }
  const id = source === "shared" ? folder.split("~")[0] : folder;
  const host = `${source}.${folder.replace("~", "--")}`;
  return {
    id,
    folder,
    source,
    name: String(meta.name ?? id).slice(0, 40),
    description: String(meta.description ?? "").slice(0, 140),
    min: Number(meta.minPlayers) || 1,
    max: Math.min(8, Number(meta.maxPlayers) || 8),
    controls: String(meta.controls ?? "").slice(0, 160),
    template: Boolean(meta.template),
    web: meta.web ?? null,
    window: Boolean(meta.window),
    site: typeof meta.site === "string" && /^https:\/\/[a-z0-9.-]+\//.test(meta.site) ? meta.site : null,
    siteOrigins: Array.isArray(meta.siteOrigins) ? meta.siteOrigins.filter((o) => typeof o === "string" && /^https:\/\/[a-z0-9.-]+$/.test(o)).slice(0, 4) : [],
    entry: typeof meta.entry === "string" ? meta.entry : "index.html",
    invite: meta.invite && typeof meta.invite === "object" ? meta.invite : null,
    coop: meta.coop ?? null,
    credit: String(meta.credit ?? "").slice(0, 110),
    native: source === "builtin" || source === "online" ? await nativeView(id, meta) : null,
    nameKey: typeof meta.nameKey === "string" && /^[\w.:-]{1,40}$/.test(meta.nameKey) ? meta.nameKey : null,
    nameMax: Math.min(24, Number(meta.nameMax) || 16),
    from: meta.from ?? null,
    order: Number(meta.order) || 500,
    hash: source === "builtin" ? "builtin" : source === "shared" ? folder.split("~")[1] ?? "" : await gameHash(source, dir),
    url: `sologame://${host}/index.html`,
    thumb: meta.thumb ? `sologame://${host}/${meta.thumb}` : null,
    dir: source === "mine" ? dir : null,
  };
}

// ---- native games: real programs, installed from this hub's own releases ----
const nativeJobs = new Map();
const nativeRunning = new Map();
let tunnel = null;
const nativeDir = (id) => path.join(paths().native, id);

async function nativeView(id, meta) {
  if (!meta.native) return null;
  const pack = nativePackage(meta, baked.repo);
  if (!pack) return { supported: false };
  const have = await installedNative(nativeDir(id));
  return {
    supported: true,
    version: pack.version,
    size: pack.size,
    installed: have?.version ?? null,
    current: have?.sha256 === pack.sha256,
    running: nativeRunning.has(id),
    job: nativeJobs.get(id)?.progress ?? null,
    hosts: Boolean(pack.hostPort),
    hostHelp: pack.hostHelp,
    pack,
  };
}

async function nativeGame(key) {
  const game = (await listGames()).find((g) => `${g.source}:${g.folder}` === key && g.native?.supported);
  if (!game) throw new Error("That game cannot be installed on this computer.");
  return game;
}

async function nativeInstall(key) {
  const game = await nativeGame(key);
  if (nativeJobs.has(game.id)) return true;
  if (nativeRunning.has(game.id)) throw new Error(`Close ${game.name} first.`);
  const job = { abort: new AbortController(), progress: { phase: "download", done: 0, total: game.native.size } };
  nativeJobs.set(game.id, job);
  const tell = (extra) => win?.webContents.send("native:progress", { id: game.id, ...job.progress, ...extra });
  installNative(game.native.pack, nativeDir(game.id), {
    signal: job.abort.signal,
    onProgress: (progress) => {
      job.progress = progress;
      tell();
    },
  })
    .then(() => {
      nativeJobs.delete(game.id);
      tell({ finished: true });
    })
    .catch((error) => {
      nativeJobs.delete(game.id);
      tell({ finished: true, error: job.abort.signal.aborted ? "cancelled" : String(error?.message ?? error) });
    });
  return true;
}

function closeTunnel() {
  tunnel?.host?.close();
  tunnel?.guest?.close();
  tunnel = null;
}

async function nativePlay({ key, join, host: hosting }) {
  const game = await nativeGame(key);
  const pack = game.native.pack;
  if (!game.native.installed) throw new Error(`${game.name} is not installed yet.`);
  const already = nativeRunning.get(game.id);
  if (already) {
    if (!join) throw new Error(`${game.name} is already open.`);
    already.replaced = true;
    already.child.kill();
    nativeRunning.delete(game.id);
    if (tunnel?.id === game.id) closeTunnel();
  }
  const name = String(loadSettings().name || "");
  const seat = Number(join);
  let child;
  if (seat >= 1 && seat <= 8 && pack.joinArgs.length) {
    closeTunnel();
    const guest = await createTunnelGuest({ protocol: pack.tunnel, send: (data) => win?.webContents.send("tunnel:out", { to: seat, d: data.toString("base64") }) });
    tunnel = { id: game.id, guest, seat };
    child = launchNative(pack, nativeDir(game.id), { name, port: guest.port, join: true });
  } else {
    child = launchNative(pack, nativeDir(game.id), { name, host: Boolean(hosting) });
    if (pack.hostPort && hosting) {
      closeTunnel();
      const host = createTunnelHost({
        port: pack.hostPort,
        protocol: pack.tunnel,
        send: (to, data) => win?.webContents.send("tunnel:out", { to, d: data.toString("base64") }),
        onUp: (up, info) => win?.webContents.send("native:hosting", { id: game.id, up, info }),
      });
      tunnel = { id: game.id, host };
    }
  }
  const entry = { child, replaced: false };
  nativeRunning.set(game.id, entry);
  const done = () => {
    if (entry.replaced || nativeRunning.get(game.id) !== entry) return;
    nativeRunning.delete(game.id);
    if (tunnel?.id === game.id) closeTunnel();
    win?.webContents.send("native:closed", game.id);
  };
  child.once("exit", done);
  child.once("error", (error) => {
    win?.webContents.send("native:progress", { id: game.id, finished: true, error: `Could not start ${game.name}: ${error.message}` });
    done();
  });
  return true;
}

// The same code the relay works out from the player's id, so the profile can show it before the relay answers.
const friendCode = (uid) => Array.from(crypto.createHash("sha256").update(`solo:${uid}`).digest().subarray(0, 8), (b) => ("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")[b & 31]).join("");

function loadStats() {
  try {
    const stats = JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "stats.json"), "utf8"));
    return stats && typeof stats === "object" ? stats : {};
  } catch {
    return {};
  }
}

async function gameHash(source, dir) {
  if (source === "online") {
    try {
      return (await fsp.readFile(path.join(dir, ".solo-hash"), "utf8")).trim();
    } catch {}
  }
  return hashDir(dir);
}

async function listGames() {
  const p = paths();
  let out = [];
  for (const source of ["builtin", "online", "mine", "shared"]) {
    let entries = [];
    try {
      entries = await fsp.readdir(p[source], { withFileTypes: true });
    } catch {}
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^[a-z0-9][a-z0-9~-]*$/.test(entry.name)) continue;
      const game = await readGame(source, entry.name, path.join(p[source], entry.name));
      if (game) out.push(game);
    }
  }
  const fresh = new Set(out.filter((g) => g.source === "online").map((g) => g.id));
  out = out.filter((g) => !(g.source === "builtin" && fresh.has(g.id)));
  for (const g of out) if (g.source === "online") g.isNew = !fs.existsSync(path.join(p.builtin, g.id));
  return out.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

function gameDir(hostname) {
  const dot = hostname.indexOf(".");
  const source = hostname.slice(0, dot);
  const folder = hostname.slice(dot + 1).replace("--", "~");
  const p = paths();
  if (!["builtin", "online", "mine", "shared"].includes(source) || !/^[a-z0-9][a-z0-9~-]*$/.test(folder)) return null;
  return path.join(p[source], folder);
}

async function packGame(folder, source = "mine") {
  const dir = path.join(paths()[source === "online" ? "online" : "mine"], folder);
  const files = {};
  let total = 0;
  for (const rel of await walk(dir)) {
    const data = await fsp.readFile(path.join(dir, rel));
    total += data.length;
    if (total > 25 * 1024 * 1024) throw new Error("This game is over 25 MB, too big to send to friends.");
    files[rel] = data.toString("base64");
  }
  return { id: folder, hash: await gameHash(source, dir), bundle: JSON.stringify({ solo: 1, id: folder, files }) };
}

async function installBundle(base, folder, bundleText, from) {
  const bundle = JSON.parse(bundleText);
  if (!bundle || bundle.solo !== 1 || typeof bundle.files !== "object") throw new Error("Not a Solo Hub game.");
  const dir = path.join(base, folder);
  await fsp.rm(dir, { recursive: true, force: true });
  for (const [rel, data] of Object.entries(bundle.files)) {
    const clean = path.normalize(rel);
    if (path.isAbsolute(clean) || clean.split(path.sep).includes("..") || typeof data !== "string") continue;
    const target = path.join(dir, clean);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, Buffer.from(data, "base64"));
  }
  if (from) {
    try {
      const metaPath = path.join(dir, "game.json");
      const meta = JSON.parse(await fsp.readFile(metaPath, "utf8"));
      meta.from = from;
      await fsp.writeFile(metaPath, JSON.stringify(meta, null, 2));
    } catch {}
  }
  return dir;
}

let win = null;
const lan = new LanRelay();

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 1040,
    minHeight: 700,
    backgroundColor: "#040604",
    title: profile ? `Solo Hub (${loadSettings().name})` : "Solo Hub",
    icon: path.join(root, "build", "icon.png"),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(here, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.setMenuBarVisibility(false);
  win.once("ready-to-show", () => win.show());
  win.on("page-title-updated", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("solohub://app/")) e.preventDefault();
  });
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type === "keyDown" && input.key === "F11") {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
  win.on("closed", () => {
    win = null;
    zombiesHost.close();
    for (const appWin of appWins.values()) appWin.close();
    for (const job of nativeJobs.values()) job.abort.abort();
    closeTunnel();
    lan.stop();
  });
  win.loadURL("solohub://app/index.html");
}

const zombiesHost = zChild
  ? null
  : createZombiesHost({
      root,
      onMessage: (m) => {
        if (m.t === "invite") win?.webContents.send("zombies:invite", m.url);
        if (m.t === "install") {
          if (m.finished && m.complete) saveSettings({ zombiesInstalled: true });
          win?.webContents.send("zombies:install", m);
        }
      },
      onClosed: () => win?.webContents.send("zombies:closed"),
    });
const zombiesInfo = () => zombiesAddon(app.getPath("userData"), root);

const appWins = new Map();
let appFriends = [];
const relaySocketBase = () => {
  let text = String(loadSettings().relay || live.relay || baked.relay || "").trim().replace(/\/+$/, "");
  if (!text) return "";
  if (!/^[a-z]+:\/\//i.test(text)) text = (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(text) || /:\d+$/.test(text) ? "ws://" : "wss://") + text;
  return text.replace(/^http/i, "ws");
};

async function openApp({ key, rel }) {
  const game = (await listGames()).find((g) => `${g.source}:${g.folder}` === key && g.window && (g.source === "builtin" || g.source === "online"));
  if (!game) throw new Error("That game is not installed.");
  const base = game.site ? new URL(game.site).origin + "/" : game.url.replace(/index\.html$/, "");
  const sub = typeof rel === "string" && /^[\w./?=&%+~-]{1,300}$/.test(rel) && !rel.includes("..") ? rel.replace(/^\/+/, "") : game.entry;
  const target = game.site ? game.site : base + sub;
  const existing = appWins.get(game.id);
  if (existing) {
    existing.loadURL(target);
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return true;
  }
  const relay = relaySocketBase();
  const appWin = new BrowserWindow({
    width: 1600,
    height: 900,
    backgroundColor: "#000000",
    title: `Solo Hub · ${game.name}`,
    icon: path.join(root, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: game.site
      ? { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, partition: `persist:site-${game.id}` }
      : { preload: path.join(here, "app-preload.cjs"), contextIsolation: false, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  if (game.site) appWin.webContents.session.setPermissionRequestHandler((contents, permission, done) => done(["pointerLock", "fullscreen"].includes(permission)));
  appWin.soloConfig = { id: game.id, invite: game.invite, name: String(loadSettings().name || "").slice(0, game.nameMax), nameKey: game.nameKey, coop: game.coop === "relay" && relay ? `${relay}/coop` : "" };
  appWin.setMenuBarVisibility(false);
  appWin.maximize();
  appWins.set(game.id, appWin);
  const wc = appWin.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (event, url) => {
    if (url.startsWith(base) || (game.site && game.siteOrigins.some((origin) => url.startsWith(origin + "/")))) return;
    event.preventDefault();
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
  wc.on("will-prevent-unload", (event) => event.preventDefault());
  wc.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F11") {
      appWin.setFullScreen(!appWin.isFullScreen());
      event.preventDefault();
    }
  });
  appWin.on("page-title-updated", (event) => event.preventDefault());
  appWin.on("closed", () => {
    appWins.delete(game.id);
    win?.webContents.send("apps:closed", game.id);
  });
  appWin.loadURL(target);
  if (game.coop === "relay") {
    const health = relay ? `${relay.replace(/^ws/i, "http")}/health` : "";
    const ok = health
      ? await fetch(health, { signal: AbortSignal.timeout(4000) })
          .then((res) => res.json())
          .then((body) => Boolean(body?.coop))
          .catch(() => false)
      : false;
    if (!ok) win?.webContents.send("apps:notice", relay ? `${game.name} co-op needs the newest relay. Restart the relay on your server once and it updates itself. Solo play works now.` : `${game.name} co-op needs a relay. Solo play works now.`);
  }
  return true;
}

let syncing = null;
function runCatalog() {
  if (!CATALOG_BASE) return Promise.resolve(false);
  syncing ||= syncCatalog({ base: CATALOG_BASE, builtinDir: paths().builtin, onlineDir: paths().online, hashDir })
    .then(({ changed, config }) => {
      const before = JSON.stringify(live);
      live = config;
      if (changed || before !== JSON.stringify(live)) win?.webContents.send("games:changed");
      return changed;
    })
    .catch(() => false)
    .finally(() => {
      syncing = null;
    });
  return syncing;
}

// The Mac build is not signed with an Apple developer certificate, so it cannot replace itself the way the
// Windows build does. It looks for a newer release instead and offers the download.
let manualUpdate = null;
let macUpdate = null;
let macBusy = false;
const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => String(v).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

async function checkMacUpdate() {
  try {
    const res = await fetch(`https://api.github.com/repos/${baked.repo}/releases/latest`, { headers: { accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return;
    const release = await res.json();
    if (!/^v\d+\.\d+\.\d+$/.test(release.tag_name ?? "") || !newer(release.tag_name, app.getVersion())) return;
    const dmg = (release.assets ?? []).find((asset) => /\.dmg$/i.test(asset.name));
    if (!dmg || !String(dmg.browser_download_url).startsWith(`https://github.com/${baked.repo}/releases/download/`)) return;
    const version = release.tag_name.slice(1);
    if (manualUpdate?.version === version || macUpdate?.version === version || macBusy) return;
    // The app replaces itself where it can: the new one is fetched and unpacked now, swapped in when asked.
    const assets = macAssets(release, baked.repo);
    if (assets && await canSwap()) {
      macBusy = true;
      try {
        const dir = path.join(app.getPath("userData"), "update");
        const staged = await stage({ assets, version, dir, appName: `${app.getName()}.app` });
        macUpdate = { version, staged, dir };
        win?.webContents.send("update:ready", version);
        return;
      } catch {} finally {
        macBusy = false;
      }
    }
    manualUpdate = { version, url: dmg.browser_download_url };
    win?.webContents.send("update:ready", `${version}|download`);
  } catch {}
}

function startUpdater() {
  if (!app.isPackaged || profile || !baked.repo) return;
  if (process.platform === "darwin") {
    checkMacUpdate();
    setInterval(checkMacUpdate, 60 * 60 * 1000);
    return;
  }
  if (process.platform !== "win32") return;
  const { autoUpdater } = updater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-downloaded", (info) => {
    pendingUpdate = info.version;
    win?.webContents.send("update:ready", info.version);
  });
  autoUpdater.on("error", () => {});
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 30 * 60 * 1000);
}

let watchTimer = null;
function watchGames() {
  try {
    fs.watch(paths().mine, { recursive: true }, () => {
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => win?.webContents.send("games:changed"), 250);
    });
  } catch {}
}

const handlers = {
  info: () => {
    const z = zombiesInfo();
    return {
      version: app.getVersion(),
      platform: process.platform,
      code: friendCode(loadSettings().uid),
      profile,
      join: joinArg,
      lan: { running: lan.running, port: lan.port, addresses: lan.addresses() },
      zombies: { origin: new URL(ZOMBIES_HOME).origin, version: z.version, custom: z.custom, installed: Boolean(loadSettings().zombiesInstalled), uncapped: loadSettings().zombiesUncapped !== false },
      defaultRelay: live.relay || baked.relay || "",
      repo: baked.repo || "",
      update: pendingUpdate || macUpdate?.version || "",
      news: String(live.news ?? "").slice(0, 200),
      gamesDir: paths().mine,
    };
  },
  "settings:get": () => loadSettings(),
  "settings:set": (patch) => {
    const clean = {};
    if (typeof patch.name === "string") clean.name = patch.name.replace(/[^\p{L}\p{N} _.\-]/gu, "").trim().slice(0, 16);
    if (Number.isInteger(patch.color)) clean.color = Math.max(0, Math.min(7, patch.color));
    if (typeof patch.relay === "string") clean.relay = patch.relay.trim().slice(0, 200);
    if (typeof patch.zombiesUncapped === "boolean") clean.zombiesUncapped = patch.zombiesUncapped;
    if (typeof patch.seenVersion === "string") clean.seenVersion = patch.seenVersion.slice(0, 20);
    if (Number.isInteger(patch.lanPort)) clean.lanPort = Math.max(1024, Math.min(65535, patch.lanPort));
    return saveSettings(clean);
  },
  "stats:get": () => {
    const stats = loadStats();
    if (!stats._since) {
      stats._since = Date.now();
      try {
        fs.writeFileSync(path.join(app.getPath("userData"), "stats.json"), JSON.stringify(stats));
      } catch {}
    }
    return stats;
  },
  // A profile backup carries the player's id (which is what their friend code and friends list hang on), name, colour and play record.
  "profile:export": async () => {
    const s = loadSettings();
    const result = await dialog.showSaveDialog(win, { defaultPath: `${(s.name || "Solo Hub").replace(/[^\w -]/g, "")} profile.solohub`, filters: [{ name: "Solo Hub profile", extensions: ["solohub"] }] });
    if (result.canceled || !result.filePath) return false;
    await fsp.writeFile(result.filePath, JSON.stringify({ soloHubProfile: 1, name: s.name, color: s.color, uid: s.uid, stats: loadStats() }));
    return true;
  },
  "profile:import": async () => {
    const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Solo Hub profile", extensions: ["solohub"] }] });
    if (result.canceled || !result.filePaths[0]) return false;
    let data;
    try {
      data = JSON.parse(await fsp.readFile(result.filePaths[0], "utf8"));
    } catch {
      throw new Error("That file is not a Solo Hub profile.");
    }
    if (data?.soloHubProfile !== 1 || typeof data.uid !== "string" || !/^[a-f0-9]{16}$/.test(data.uid)) throw new Error("That file is not a Solo Hub profile.");
    const stats = {};
    for (const [id, entry] of Object.entries(data.stats && typeof data.stats === "object" ? data.stats : {})) {
      if (id === "_since" && Number.isFinite(entry)) stats._since = entry;
      else if (/^[a-z0-9][a-z0-9-]{0,31}$/.test(id) && entry && typeof entry === "object")
        stats[id] = { seconds: Math.max(0, Number(entry.seconds) || 0), plays: Math.max(0, Number(entry.plays) || 0), last: Math.max(0, Number(entry.last) || 0) };
    }
    saveSettings({
      uid: data.uid,
      name: String(data.name ?? "").replace(/[^\p{L}\p{N} _.\-]/gu, "").trim().slice(0, 16) || loadSettings().name,
      color: Number.isInteger(data.color) ? Math.max(0, Math.min(7, data.color)) : loadSettings().color,
    });
    fs.writeFileSync(path.join(app.getPath("userData"), "stats.json"), JSON.stringify(stats));
    return true;
  },
  "stats:add": ({ id, seconds }) => {
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(id)) return loadStats();
    const stats = loadStats();
    const entry = stats[id] ?? { seconds: 0, plays: 0, last: 0 };
    entry.seconds += Math.max(0, Math.min(24 * 3600, Math.round(Number(seconds) || 0)));
    entry.plays += 1;
    entry.last = Date.now();
    stats[id] = entry;
    fs.writeFileSync(path.join(app.getPath("userData"), "stats.json"), JSON.stringify(stats));
    return stats;
  },
  "games:list": () => listGames(),
  "games:create": async ({ name, template }) => {
    const id = slug(name);
    if (!id) throw new Error("Give your game a name first.");
    const sources = { arena: path.join(paths().builtin, "tag"), board: path.join(paths().builtin, "four-in-a-row"), blank: path.join(paths().templates, "blank") };
    const src = sources[template] ?? sources.blank;
    const dest = path.join(paths().mine, id);
    if (fs.existsSync(dest)) throw new Error("You already have a game with that name.");
    if (!fs.existsSync(src)) throw new Error("Unknown template.");
    await fsp.cp(src, dest, { recursive: true });
    await fsp.copyFile(path.join(root, "SOLO_SDK.md"), path.join(dest, "SOLO_SDK.md")).catch(() => {});
    const metaPath = path.join(dest, "game.json");
    const meta = JSON.parse(await fsp.readFile(metaPath, "utf8"));
    meta.name = String(name).trim().slice(0, 40);
    delete meta.template;
    delete meta.order;
    await fsp.writeFile(metaPath, JSON.stringify(meta, null, 2));
    return id;
  },
  "games:open": (folder) => shell.openPath(folder ? path.join(paths().mine, slug(folder)) : paths().mine),
  "games:remove": async ({ source, folder }) => {
    if (!["mine", "shared"].includes(source) || !/^[a-z0-9][a-z0-9~-]*$/.test(folder)) return false;
    const dir = path.join(paths()[source], folder);
    if (source === "mine") await shell.trashItem(dir);
    else await fsp.rm(dir, { recursive: true, force: true });
    return true;
  },
  "games:pack": ({ folder, source }) => packGame(slug(folder), source),
  "games:has": async ({ id, hash }) => {
    const clean = String(hash).replace(/[^a-f0-9]/g, "");
    if (fs.existsSync(path.join(paths().shared, `${slug(id)}~${clean}`, "game.json"))) return true;
    const online = path.join(paths().online, slug(id));
    return fs.existsSync(online) && (await gameHash("online", online)) === clean;
  },
  "catalog:sync": () => runCatalog(),
  "native:install": ({ key }) => nativeInstall(String(key)),
  "native:cancel": ({ id }) => {
    nativeJobs.get(String(id))?.abort.abort();
    return true;
  },
  "native:uninstall": async ({ key }) => {
    const game = await nativeGame(String(key));
    if (nativeRunning.has(game.id) || nativeJobs.has(game.id)) throw new Error(`Close ${game.name} first.`);
    await fsp.rm(nativeDir(game.id), { recursive: true, force: true });
    return true;
  },
  "native:play": (options) => nativePlay({ key: String(options?.key ?? ""), join: options?.join, host: options?.host }),
  "native:folder": async ({ key }) => {
    const game = await nativeGame(String(key));
    if (game.native.installed) shell.openPath(nativeDir(game.id));
    return true;
  },
  "apps:open": (options) => openApp({ key: String(options?.key ?? ""), rel: options?.rel }),
  "update:install": async () => {
    if (macUpdate) {
      try {
        await swapAndRelaunch(macUpdate);
        setTimeout(() => app.quit(), 150);
        return true;
      } catch {
        // It could be fetched but not put in place: offer the download as before.
        const failed = macUpdate;
        macUpdate = null;
        if (baked.repo) shell.openExternal(`https://github.com/${baked.repo}/releases/tag/v${failed.version}`);
        return false;
      }
    }
    if (manualUpdate) {
      shell.openExternal(manualUpdate.url);
      return true;
    }
    if (pendingUpdate) updater.autoUpdater.quitAndInstall(true, true);
    return Boolean(pendingUpdate);
  },
  "games:install": async ({ id, hash, bundle, from }) => {
    const folder = `${slug(id)}~${String(hash).replace(/[^a-f0-9]/g, "")}`;
    for (const old of await fsp.readdir(paths().shared)) {
      if (old.startsWith(`${slug(id)}~`) && old !== folder) await fsp.rm(path.join(paths().shared, old), { recursive: true, force: true });
    }
    await installBundle(paths().shared, folder, bundle, String(from ?? "").slice(0, 16));
    return folder;
  },
  "games:export": async (folder) => {
    const packed = await packGame(slug(folder), "mine");
    const result = await dialog.showSaveDialog(win, { defaultPath: `${packed.id}.sologame`, filters: [{ name: "Solo Hub game", extensions: ["sologame"] }] });
    if (result.canceled) return false;
    await fsp.writeFile(result.filePath, packed.bundle);
    return true;
  },
  "games:import": async () => {
    const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Solo Hub game", extensions: ["sologame"] }] });
    if (result.canceled) return null;
    const text = await fsp.readFile(result.filePaths[0], "utf8");
    let id = slug(JSON.parse(text).id) || "imported-game";
    while (fs.existsSync(path.join(paths().mine, id))) id = `${id}-2`;
    await installBundle(paths().mine, id, text);
    return id;
  },
  "lan:start": async (port) => {
    await lan.start(Number(port) || loadSettings().lanPort || 7777);
    return { running: true, port: lan.port, addresses: lan.addresses() };
  },
  "lan:stop": () => {
    lan.stop();
    return { running: false, port: 0, addresses: lan.addresses() };
  },
  "zombies:open": (options) =>
    zombiesHost.open({
      url: options?.url,
      host: Boolean(options?.host),
      install: Boolean(options?.install),
      settings: loadSettings(),
      relay: loadSettings().relay || live.relay || baked.relay || "",
      addonUrl: live.zombiesAddon,
    }),
  "zombies:pickAddon": async () => {
    const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "coop.js", extensions: ["js"] }] });
    if (result.canceled) return null;
    const code = await fsp.readFile(result.filePaths[0], "utf8");
    if (!code.includes("__bo1Coop")) throw new Error("That file is not the zombies co-op add-on (coop.js).");
    const dest = path.join(app.getPath("userData"), "addons", "zombies-coop.js");
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, code);
    return zombiesInfo().version;
  },
  "zombies:resetAddon": async () => {
    await fsp.rm(path.join(app.getPath("userData"), "addons", "zombies-coop.js"), { force: true });
    return zombiesInfo().version;
  },
  "clipboard:write": (text) => clipboard.writeText(String(text).slice(0, 2000)),
  "open:external": (url) => (/^https:\/\//.test(url) ? shell.openExternal(url) : false),
  "window:fullscreen": () => {
    win.setFullScreen(!win.isFullScreen());
    return win.isFullScreen();
  },
  "tester:spawn": (join) => {
    const n = 2 + Math.floor(Math.random() * 7);
    const args = app.isPackaged ? [] : [app.getAppPath()];
    args.push(`--profile=test${n}`, `--join=${String(join).replace(/[^A-Za-z0-9@.:\-/]/g, "")}`);
    if (process.argv.includes("--no-sandbox")) args.push("--no-sandbox");
    spawn(process.execPath, args, { detached: true, stdio: "ignore" }).unref();
    return true;
  },
};

app.whenReady().then(() => {
  if (zChild) return void runZombiesChild({ root, here, config: zConfig });
  fsp.rm(path.join(app.getPath("userData"), "Partitions", "zombies"), { recursive: true, force: true }).catch(() => {});
  protocol.handle("solohub", (request) => {
    const url = new URL(request.url);
    if (url.hostname !== "app") return new Response("no", { status: 404 });
    return serve(path.join(root, "app"), url.pathname === "/" ? "index.html" : url.pathname.slice(1));
  });
  protocol.handle("sologame", (request) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/__solo/")) return serve(path.join(root, "app", "sdk"), url.pathname.slice(8));
    const dir = gameDir(url.hostname);
    if (!dir) return new Response("no", { status: 404 });
    return serve(dir, url.pathname === "/" ? "index.html" : url.pathname.slice(1), request.headers.get("range") || "");
  });
  session.defaultSession.setPermissionRequestHandler((contents, permission, done, details) => {
    if (["pointerLock", "fullscreen", "clipboard-sanitized-write"].includes(permission)) return done(true);
    const own = [...appWins.values()].some((w) => w.webContents === contents);
    done(own && permission === "media" && !details?.mediaTypes?.includes("video"));
  });
  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel, async (event, payload) => {
      if (event.sender !== win?.webContents) throw new Error("not allowed");
      return fn(payload);
    });
  }
  ipcMain.on("tunnel:in", (event, m) => {
    if (event.sender !== win?.webContents || !tunnel || typeof m?.d !== "string" || m.d.length > 8000) return;
    const seat = Number(m.from);
    const data = Buffer.from(m.d, "base64");
    if (tunnel.host && seat >= 1 && seat <= 8) tunnel.host.packet(seat, data);
    else if (tunnel.guest && seat === tunnel.seat) tunnel.guest.packet(data);
  });
  ipcMain.on("tunnel:drop", (event, seat) => {
    if (event.sender === win?.webContents) tunnel?.host?.drop(Number(seat));
  });
  ipcMain.on("app:config", (event) => {
    const owner = [...appWins.values()].find((w) => w.webContents === event.sender);
    event.returnValue = owner?.soloConfig ?? {};
  });
  // Friends inside a game: the hub window keeps the list and sends the invites; a game's window asks through here.
  const appOwner = (event) => [...appWins.values()].find((w) => w.webContents === event.sender);
  const relOk = (rel) => typeof rel === "string" && /^[\w./?=&%+~-]{1,100}$/.test(rel) && !rel.includes("..");
  ipcMain.on("apps:friends", (event, list) => {
    if (event.sender !== win?.webContents || !Array.isArray(list)) return;
    appFriends = list
      .slice(0, 200)
      .filter((f) => f && /^[\w-]{1,24}$/.test(String(f.code)))
      .map((f) => ({ code: String(f.code), name: String(f.name ?? "").slice(0, 24), online: f.online === true, status: String(f.status ?? "").slice(0, 60) }));
    for (const w of appWins.values()) if (!w.isDestroyed()) w.webContents.send("app:friends", appFriends);
  });
  ipcMain.handle("app:friends", (event) => (appOwner(event) ? appFriends : []));
  ipcMain.handle("app:invite-friend", (event, payload) => {
    const owner = appOwner(event);
    const code = String(payload?.code ?? "");
    if (!owner || !win || win.isDestroyed() || !relOk(payload?.rel) || !appFriends.some((f) => f.code === code && f.online)) return false;
    win.webContents.send("apps:invite-friend", { id: owner.soloConfig.id, code, rel: payload.rel });
    return true;
  });
  // Leaderboards: a game's window gives a time or asks for a board; the hub window (which holds the account) does it.
  // A game may only use boards under its own id ("<id>:<what>").
  const boardOk = (owner, board) => typeof board === "string" && /^[a-z0-9-]{1,24}:[a-z0-9-]{1,24}$/.test(board) && board.startsWith(`${owner.soloConfig.id}:`);
  const boardAsks = new Map();
  let boardAsk = 0;
  ipcMain.handle("app:score", (event, payload) => {
    const owner = appOwner(event);
    const value = Number(payload?.value);
    if (!owner || !win || win.isDestroyed() || !boardOk(owner, payload?.board) || !Number.isFinite(value) || value < 1 || value > 86400) return false;
    win.webContents.send("apps:score", { board: payload.board, value, detail: String(payload.detail ?? "").slice(0, 60) });
    return true;
  });
  ipcMain.handle("app:board", (event, payload) => {
    const owner = appOwner(event);
    if (!owner || !win || win.isDestroyed() || !boardOk(owner, payload?.board)) return null;
    const ask = ++boardAsk;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        boardAsks.delete(ask);
        resolve(null);
      }, 8000);
      boardAsks.set(ask, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
      win.webContents.send("apps:board", { ask, board: payload.board });
    });
  });
  ipcMain.on("apps:board-answer", (event, answer) => {
    if (event.sender !== win?.webContents) return;
    const waiting = boardAsks.get(Number(answer?.ask));
    if (!waiting) return;
    boardAsks.delete(Number(answer.ask));
    const r = answer.result;
    waiting(
      r && Array.isArray(r.rows)
        ? {
            board: String(r.board ?? ""),
            rows: r.rows.slice(0, 100).map((x) => ({ rank: Number(x.rank) || 0, name: String(x.name ?? "").slice(0, 24), v: Number(x.v) || 0, at: Number(x.at) || 0, d: String(x.d ?? "").slice(0, 60), you: x.you === true, friend: x.friend === true })),
            you: r.you ? { rank: Number(r.you.rank) || 0, v: Number(r.you.v) || 0 } : null,
            with: Number(r.with) || 0,
            accounts: Number(r.accounts) || 0,
          }
        : null,
    );
  });
  ipcMain.on("apps:invited", (event, invite) => {
    if (event.sender !== win?.webContents || !relOk(invite?.rel)) return;
    const target = appWins.get(String(invite?.id ?? ""));
    if (target && !target.isDestroyed()) target.webContents.send("app:invited", { name: String(invite.name ?? "").slice(0, 24), rel: invite.rel });
  });
  ipcMain.on("app:invite", (event, rel) => {
    const owner = [...appWins.values()].find((w) => w.webContents === event.sender);
    if (owner && typeof rel === "string" && /^[\w./?=&%+~-]{1,300}$/.test(rel)) win?.webContents.send("apps:invite", { id: owner.soloConfig.id, rel });
  });
  createWindow();
  watchGames();
  runCatalog();
  setInterval(runCatalog, 10 * 60 * 1000);
  startUpdater();
});

app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.on("window-all-closed", () => app.quit());
