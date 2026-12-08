import { app, BrowserWindow, ipcMain, protocol, shell, dialog, clipboard, session } from "electron";
import path from "node:path";
import fs from "node:fs";
import fsp from "node:fs/promises";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import updater from "electron-updater";
import { LanRelay } from "./lan-relay.js";
import { syncCatalog } from "./catalog.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const arg = (name) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : "";
};
const profile = arg("profile").replace(/[^a-z0-9]/gi, "").slice(0, 16);
const joinArg = arg("join");
const VEL = "https://vel.gg";
const ZOMBIES_HOME = process.env.SOLO_ZOMBIES_URL || `${VEL}/bsz`;
const ZOMBIES_DEFAULT_RELAY = "https://bo1z-coop-4p-relay.allanlotta.workers.dev";
const ZOMBIES_ADDON_URL = "https://raw.githubusercontent.com/AllanLotta/bo1-zombies-coop/main/extension/coop.js";
let baked = {};
try {
  baked = JSON.parse(fs.readFileSync(path.join(root, "hub.config.json"), "utf8"));
} catch {}
const CATALOG_BASE = process.env.SOLO_CATALOG_URL || (baked.repo ? `https://raw.githubusercontent.com/${baked.repo}/${baked.branch || "main"}/` : "");
let live = {};
let pendingUpdate = "";

if (process.env.SOLO_USER_DATA) app.setPath("userData", process.env.SOLO_USER_DATA);
else if (profile) app.setPath("userData", path.join(app.getPath("userData"), "profiles", profile));

if (!profile && !process.env.SOLO_USER_DATA && !app.requestSingleInstanceLock()) app.quit();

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
};

async function serve(base, rel) {
  const target = path.normalize(path.join(base, decodeURIComponent(rel)));
  if (target !== base && !target.startsWith(base + path.sep)) return new Response("no", { status: 403 });
  try {
    const stat = await fsp.stat(target);
    const file = stat.isDirectory() ? path.join(target, "index.html") : target;
    const body = await fsp.readFile(file);
    return new Response(body, {
      headers: { "content-type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" },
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
    from: meta.from ?? null,
    order: Number(meta.order) || 500,
    hash: source === "builtin" ? "builtin" : source === "shared" ? folder.split("~")[1] ?? "" : await gameHash(source, dir),
    url: `sologame://${host}/index.html`,
    thumb: meta.thumb ? `sologame://${host}/${meta.thumb}` : null,
    dir: source === "mine" ? dir : null,
  };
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
let zombiesWin = null;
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
    if (zombiesWin) zombiesWin.close();
    lan.stop();
  });
  win.loadURL("solohub://app/index.html");
}

const newer = (a, b) => {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i += 1) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
};

async function refreshZombiesAddon() {
  try {
    const res = await fetch(live.zombiesAddon || ZOMBIES_ADDON_URL, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!res.ok) return;
    const code = await res.text();
    const version = code.match(/VERSION\s*=\s*"([\d.]+)"/)?.[1];
    if (!version || !code.includes("__bo1Coop") || !newer(version, zombiesAddon().version)) return;
    const dest = path.join(app.getPath("userData"), "addons", "zombies-coop.js");
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, code);
  } catch {}
}

function zombiesAddon() {
  const custom = path.join(app.getPath("userData"), "addons", "zombies-coop.js");
  const bundled = path.join(root, "addons", "zombies", "coop.js");
  const read = (file) => {
    try {
      const code = fs.readFileSync(file, "utf8");
      return { file, code, version: code.match(/VERSION\s*=\s*"([\d.]+)"/)?.[1] ?? "0" };
    } catch {
      return null;
    }
  };
  const a = read(custom);
  const b = read(bundled);
  const pick = a && (!b || !newer(b.version, a.version)) ? a : b;
  return pick ? { ...pick, custom: pick === a } : { file: "", code: "", version: "0", custom: false };
}

function buildZombiesPreload() {
  const head = fs.readFileSync(path.join(here, "zombies-head.js"), "utf8");
  const out = path.join(app.getPath("userData"), "zombies-preload.js");
  fs.writeFileSync(out, head.replace("/*__COOP__*/", () => zombiesAddon().code));
  return out;
}

async function relaySupportsZombies(relay) {
  if (!/^https:\/\//.test(relay)) return false;
  try {
    const res = await fetch(`${relay}/health`, { signal: AbortSignal.timeout(4000) });
    return Boolean((await res.json()).zombies);
  } catch {
    return false;
  }
}

let zombiesConfig = { name: "", relay: "" };
async function openZombies(url) {
  const s = loadSettings();
  await refreshZombiesAddon();
  let relay = String(s.relay || live.relay || baked.relay || "").trim().replace(/^wss:/, "https:").replace(/\/+$/, "");
  if (relay && !/^[a-z]+:\/\//.test(relay)) relay = `https://${relay}`;
  zombiesConfig = { name: s.name, relay: (await relaySupportsZombies(relay)) ? relay : "", defaultRelay: ZOMBIES_DEFAULT_RELAY };
  const allowed = (u) => u.startsWith(`${new URL(ZOMBIES_HOME).origin}/`);
  const target = url && allowed(url) ? url : ZOMBIES_HOME;
  if (zombiesWin) {
    zombiesWin.loadURL(target);
    zombiesWin.focus();
    return true;
  }
  zombiesWin = new BrowserWindow({
    width: 1440,
    height: 900,
    backgroundColor: "#000000",
    title: "Solo Hub · Zombies Co-op",
    icon: path.join(root, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: buildZombiesPreload(),
      partition: "persist:zombies",
      contextIsolation: false,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  zombiesWin.setMenuBarVisibility(false);
  const wc = zombiesWin.webContents;
  wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|solo-hub|SoloHub|Solo Hub)\/\S+/gi, ""));
  wc.session.setPermissionRequestHandler((contents, permission, done) => {
    done(["pointerLock", "fullscreen", "clipboard-sanitized-write", "keyboardLock"].includes(permission));
  });
  wc.setWindowOpenHandler(({ url: next }) => {
    if (allowed(next)) wc.loadURL(next);
    else if (/^https:\/\//.test(next)) shell.openExternal(next);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, next) => {
    if (allowed(next)) return;
    e.preventDefault();
    if (/^https:\/\//.test(next)) shell.openExternal(next);
  });
  zombiesWin.on("page-title-updated", (e) => e.preventDefault());
  zombiesWin.on("closed", () => {
    zombiesWin = null;
    win?.webContents.send("zombies:closed");
  });
  zombiesWin.loadURL(target);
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

function startUpdater() {
  if (!app.isPackaged || profile || !baked.repo) return;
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
    const z = zombiesAddon();
    return {
      version: app.getVersion(),
      profile,
      join: joinArg,
      lan: { running: lan.running, port: lan.port, addresses: lan.addresses() },
      zombies: { version: z.version, custom: z.custom },
      defaultRelay: live.relay || baked.relay || "",
      repo: baked.repo || "",
      update: pendingUpdate,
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
    if (Number.isInteger(patch.lanPort)) clean.lanPort = Math.max(1024, Math.min(65535, patch.lanPort));
    return saveSettings(clean);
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
  "update:install": () => {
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
  "zombies:open": (url) => openZombies(url),
  "zombies:pickAddon": async () => {
    const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "coop.js", extensions: ["js"] }] });
    if (result.canceled) return null;
    const code = await fsp.readFile(result.filePaths[0], "utf8");
    if (!code.includes("__bo1Coop")) throw new Error("That file is not the zombies co-op add-on (coop.js).");
    const dest = path.join(app.getPath("userData"), "addons", "zombies-coop.js");
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, code);
    return zombiesAddon().version;
  },
  "zombies:resetAddon": async () => {
    await fsp.rm(path.join(app.getPath("userData"), "addons", "zombies-coop.js"), { force: true });
    return zombiesAddon().version;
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
    return serve(dir, url.pathname === "/" ? "index.html" : url.pathname.slice(1));
  });
  session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(["pointerLock", "fullscreen", "clipboard-sanitized-write"].includes(permission)));
  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel, async (event, payload) => {
      if (event.sender !== win?.webContents) throw new Error("not allowed");
      return fn(payload);
    });
  }
  ipcMain.on("zombies:config", (event) => {
    event.returnValue = event.sender === zombiesWin?.webContents ? zombiesConfig : {};
  });
  ipcMain.on("zombies:invite", (event, link) => {
    if (event.sender !== zombiesWin?.webContents || typeof link !== "string") return;
    if (link.startsWith(`${new URL(ZOMBIES_HOME).origin}/`)) win?.webContents.send("zombies:invite", link.slice(0, 500));
  });
  ipcMain.on("zombies:fullscreen", (event) => {
    if (event.sender === zombiesWin?.webContents) zombiesWin.setFullScreen(!zombiesWin.isFullScreen());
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
