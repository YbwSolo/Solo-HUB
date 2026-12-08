import { app, BrowserWindow, ipcMain, shell } from "electron";
import path from "node:path";
import fs from "node:fs";
import fsp from "node:fs/promises";
import net from "node:net";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { startForwarder } from "./forwarder.js";
import { skinAddon } from "./addon-skin.js";

export const ZOMBIES_HOME = process.env.SOLO_ZOMBIES_URL || "https://vel.gg/bsz";
const ORIGIN = new URL(ZOMBIES_HOME).origin;
const DEFAULT_RELAY = "https://bo1z-coop-4p-relay.allanlotta.workers.dev";
const ADDON_URL = "https://raw.githubusercontent.com/AllanLotta/bo1-zombies-coop/main/extension/coop.js";
const allowed = (url) => typeof url === "string" && url.startsWith(`${ORIGIN}/`);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const newer = (a, b) => {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i += 1) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
};

export function zombiesAddon(dataDir, root) {
  const read = (file) => {
    try {
      const code = fs.readFileSync(file, "utf8");
      return { file, code, version: code.match(/VERSION\s*=\s*"([\d.]+)"/)?.[1] ?? "0" };
    } catch {
      return null;
    }
  };
  const a = read(path.join(dataDir, "addons", "zombies-coop.js"));
  const b = read(path.join(root, "addons", "zombies", "coop.js"));
  const pick = a && (!b || !newer(b.version, a.version)) ? a : b;
  return pick ? { ...pick, custom: pick === a } : { file: "", code: "", version: "0", custom: false };
}

export async function refreshZombiesAddon(dataDir, root, url) {
  try {
    const res = await fetch(url || ADDON_URL, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!res.ok) return;
    const code = await res.text();
    const version = code.match(/VERSION\s*=\s*"([\d.]+)"/)?.[1];
    if (!version || !code.includes("__bo1Coop") || !newer(version, zombiesAddon(dataDir, root).version)) return;
    const dest = path.join(dataDir, "addons", "zombies-coop.js");
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.writeFile(dest, code);
  } catch {}
}

const LOCAL = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/;

async function relaySupportsZombies(relay) {
  if (!/^https?:\/\//.test(relay)) return false;
  try {
    const res = await fetch(`${relay}/health`, { signal: AbortSignal.timeout(4000) });
    return Boolean((await res.json()).zombies);
  } catch {
    return false;
  }
}

const roomCode = () => {
  const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";
  return Array.from(crypto.randomBytes(16), (b) => alphabet[b & 31]).join("").match(/.{4}/g).join("-");
};

export function createZombiesHost({ root, onMessage, onClosed }) {
  let socket = null;
  let server = null;
  let child = null;
  let starting = null;

  const send = (message) => {
    if (socket) socket.write(JSON.stringify(message) + "\n");
  };

  async function open({ url, host, install, settings, relay, addonUrl }) {
    const hubData = app.getPath("userData");
    const target = host ? `${ZOMBIES_HOME}#coop=host&coopRoom=${roomCode()}` : allowed(url) ? url : ZOMBIES_HOME;
    if (socket) {
      send(install ? { t: "install" } : { t: "open", url: target });
      return true;
    }
    if (starting) return starting;
    starting = (async () => {
      await refreshZombiesAddon(hubData, root, addonUrl);
      let clean = String(relay || "").trim().replace(/\/+$/, "");
      if (clean && !/^[a-z]+:\/\//i.test(clean)) clean = (LOCAL.test(clean) || /:\d+$/.test(clean) ? "http://" : "https://") + clean;
      clean = clean.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
      const usable = clean ? await relaySupportsZombies(clean) : false;
      const direct = usable && /^https:\/\/[^/]*\.[^/]*$/.test(clean) && !/^https:\/\/[\d.:]+$/.test(clean);
      const token = crypto.randomBytes(16).toString("hex");
      server = net.createServer((sock) => {
        let buffer = "";
        let trusted = false;
        sock.setEncoding("utf8");
        sock.on("data", (chunk) => {
          buffer += chunk;
          let cut;
          while ((cut = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 1);
            if (!trusted) {
              if (line !== token) return sock.destroy();
              trusted = true;
              socket = sock;
              continue;
            }
            try {
              onMessage(JSON.parse(line));
            } catch {}
          }
        });
        sock.on("error", () => {});
        sock.on("close", () => {
          if (socket !== sock) return;
          socket = null;
          server?.close();
          server = null;
          child = null;
          onClosed();
        });
      });
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      const config = {
        port: server.address().port,
        token,
        hubData,
        userData: path.join(hubData, "zombies-profile"),
        name: settings.name,
        relay: direct ? clean : "",
        forward: usable && !direct ? clean.replace(/^http/, "ws") : "",
        uncapped: settings.zombiesUncapped !== false,
        url: target,
        install: Boolean(install),
      };
      const args = app.isPackaged ? [] : [app.getAppPath()];
      args.push("--zombies-child");
      if (process.argv.includes("--no-sandbox")) args.push("--no-sandbox");
      child = spawn(process.execPath, args, { env: { ...process.env, SOLO_Z: JSON.stringify(config) }, stdio: "ignore" });
      child.on("exit", () => {
        if (socket) return;
        server?.close();
        server = null;
        child = null;
        onClosed();
      });
      return true;
    })().finally(() => {
      starting = null;
    });
    return starting;
  }

  return {
    open,
    get running() {
      return Boolean(child);
    },
    close() {
      send({ t: "quit" });
      setTimeout(() => child?.kill(), 1500);
    },
  };
}

function artCss(config, root) {
  const find = (name) => {
    for (const dir of [path.join(config.hubData, "zombies-art"), path.join(root, "addons", "zombies-art")]) {
      for (const [ext, mime] of [["jpg", "image/jpeg"], ["png", "image/png"], ["webp", "image/webp"]]) {
        const file = path.join(dir, `${name}.${ext}`);
        try {
          if (fs.statSync(file).size < 6 * 1024 * 1024) return `url(data:${mime};base64,${fs.readFileSync(file).toString("base64")})`;
        } catch {}
      }
    }
    return "";
  };
  const menu = find("menu");
  let css = "";
  if (menu) css += `#flow-choices{background-image:linear-gradient(rgba(0,0,0,.4),rgba(0,0,0,.64)),${menu}!important;background-size:cover,cover!important;background-position:center,center!important}`;
  return css;
}

export function prepareZombiesChild() {
  const config = JSON.parse(process.env.SOLO_Z || "{}");
  app.setPath("userData", config.userData);
  app.commandLine.appendSwitch("disable-features", "LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults");
  for (const flag of ["force_high_performance_gpu", "ignore-gpu-blocklist", "enable-gpu-rasterization", "enable-zero-copy", "disable-renderer-backgrounding", "disable-background-timer-throttling", "disable-backgrounding-occluded-windows"]) {
    app.commandLine.appendSwitch(flag);
  }
  if (config.uncapped) {
    app.commandLine.appendSwitch("disable-frame-rate-limit");
    app.commandLine.appendSwitch("disable-gpu-vsync");
  }
  return config;
}

export async function runZombiesChild({ root, here, config }) {
  let win = null;
  let local = "";
  if (config.forward) {
    try {
      local = (await startForwarder(config.forward, ORIGIN)).url;
    } catch {}
  }
  const landingPath = new URL(ZOMBIES_HOME).pathname.replace(/\/$/, "");
  const route = (url) => {
    if (!local) return url;
    try {
      const u = new URL(url);
      if (u.pathname.replace(/\/$/, "") !== landingPath || u.search) return url;
      const hash = u.hash.slice(1);
      const params = new URLSearchParams(/(^|&)coop=/.test(hash) ? hash : "");
      if (params.get("coopRelay") === local) return url;
      if (!params.has("coop")) params.set("coop", "solo");
      params.delete("relay");
      params.set("coopRelay", local);
      u.hash = params.toString();
      return u.href;
    } catch {
      return url;
    }
  };
  let installing = false;
  let cancelled = false;
  const hub = net.connect(config.port, "127.0.0.1", () => hub.write(config.token + "\n"));
  const tell = (message) => {
    if (!hub.destroyed) hub.write(JSON.stringify(message) + "\n");
  };
  hub.setEncoding("utf8");
  let buffer = "";
  hub.on("data", (chunk) => {
    buffer += chunk;
    let cut;
    while ((cut = buffer.indexOf("\n")) >= 0) {
      let m;
      try {
        m = JSON.parse(buffer.slice(0, cut));
      } catch {}
      buffer = buffer.slice(cut + 1);
      if (!m) continue;
      if (m.t === "quit") app.quit();
      if (m.t === "open" && allowed(m.url) && win) {
        cancelled = true;
        win.loadURL(route(m.url));
        if (win.isMinimized()) win.restore();
        win.focus();
      }
      if (m.t === "install" && win) {
        win.focus();
        install();
      }
    }
  });
  hub.on("error", () => app.quit());
  hub.on("close", () => app.quit());

  const addon = zombiesAddon(config.hubData, root);
  const head = fs.readFileSync(path.join(here, "zombies-head.js"), "utf8");
  const preload = path.join(app.getPath("userData"), "zombies-preload.js");
  fs.mkdirSync(path.dirname(preload), { recursive: true });
  const skinned = skinAddon(addon.code).code;
  fs.writeFileSync(preload, head.replace("/*__COOP__*/", () => skinned));

  const css = artCss(config, root);
  ipcMain.on("zombies:config", (event) => {
    event.returnValue = { name: config.name, relay: config.relay, defaultRelay: DEFAULT_RELAY, css };
  });
  ipcMain.on("zombies:invite", (event, link) => {
    if (allowed(link) && !installing) tell({ t: "invite", url: link.slice(0, 500) });
  });
  ipcMain.on("zombies:fullscreen", () => win?.setFullScreen(!win.isFullScreen()));

  win = new BrowserWindow({
    width: 1600,
    height: 900,
    backgroundColor: "#000000",
    title: "Solo Hub · Zombies Co-op",
    icon: path.join(root, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { preload, contextIsolation: false, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  win.setMenuBarVisibility(false);
  win.maximize();
  const wc = win.webContents;
  wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|solo-hub|SoloHub|Solo Hub)\/\S+/gi, ""));
  wc.session.setPermissionRequestHandler((contents, permission, done) => done(["pointerLock", "fullscreen", "clipboard-sanitized-write", "keyboardLock", "local-network-access", "local-network", "loopback-network"].includes(permission)));
  wc.setWindowOpenHandler(({ url }) => {
    if (allowed(url)) wc.loadURL(route(url));
    else if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (event, url) => {
    if (allowed(url)) {
      const better = route(url);
      if (better !== url) {
        event.preventDefault();
        wc.loadURL(better);
      }
      return;
    }
    event.preventDefault();
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
  wc.on("will-prevent-unload", (event) => event.preventDefault());
  win.on("page-title-updated", (event) => event.preventDefault());
  win.on("closed", () => {
    win = null;
    app.quit();
  });

  const run = (code, gesture = false) => (win ? wc.executeJavaScript(code, gesture).catch(() => null) : Promise.resolve(null));
  const banner = (text) =>
    run(`(() => {
      let el = document.getElementById("solo-install");
      if (!el) {
        el = document.createElement("div");
        el.id = "solo-install";
        el.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483647;padding:12px 22px;border-radius:14px;background:rgba(4,12,7,.94);border:1px solid #3dff8a;color:#f2f7f3;font:600 14px/1.5 system-ui,sans-serif;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.6);pointer-events:none;max-width:80vw";
        document.documentElement.append(el);
      }
      el.textContent = ${JSON.stringify(text)};
    })()`);

  async function install() {
    if (installing) return;
    installing = true;
    cancelled = false;
    const done = [];
    const failed = [];
    let maps = [];
    try {
      const build = await (await fetch(`${ZOMBIES_HOME}/coop-build.json`, { cache: "no-store", signal: AbortSignal.timeout(15000) })).json();
      maps = build.maps.filter((m) => /^[a-z]+$/.test(m.slug)).map((m) => ({ slug: m.slug, name: String(m.name).slice(0, 40) }));
    } catch {}
    if (!maps.length) {
      installing = false;
      tell({ t: "install", finished: true, done, failed: ["the map list could not be loaded"] });
      return;
    }
    for (let i = 0; i < maps.length && win && !cancelled; i += 1) {
      const map = maps[i];
      const label = `Solo Hub is installing map ${i + 1} of ${maps.length}: ${map.name}`;
      const report = (text) => {
        banner(`${label}. ${text} Close this window to stop; it carries on where it left off next time.`);
        tell({ t: "install", i: i + 1, n: maps.length, name: map.name, text });
      };
      try {
        await wc.loadURL(`${ZOMBIES_HOME}/${map.slug}?mode=single&guns=classic`);
      } catch {}
      report("Checking files.");
      let status = null;
      for (let tries = 0; tries < 90 && win && !cancelled && !status; tries += 1) {
        await wait(1000);
        status = await run(`(() => {
          const five = window.five;
          if (!five) return null;
          if (five.screen === "error") return { error: document.getElementById("status")?.textContent || "error" };
          const e = five.events?.find((x) => x.type === "cache-status");
          return e ? { ready: Boolean(e.ready), missing: e.missingBytes || 0 } : null;
        })()`);
      }
      if (cancelled || !win) break;
      if (!status || status.error) {
        failed.push(`${map.name} (${status?.error ?? "the page did not answer"})`);
        continue;
      }
      if (status.ready && !status.missing) {
        done.push(map.name);
        continue;
      }
      await run(`document.getElementById("play")?.click()`, true);
      let last = "";
      let lastChange = Date.now();
      let result = "";
      while (win && !cancelled && !result) {
        await wait(1000);
        const s = await run(`(() => {
          const five = window.five;
          return five ? { screen: five.screen, text: document.getElementById("transfer-details")?.textContent || "", status: document.getElementById("status")?.textContent || "" } : null;
        })()`);
        if (!s) continue;
        const key = `${s.screen}|${s.text}`;
        if (key !== last) {
          last = key;
          lastChange = Date.now();
          report(s.text ? `${s.text}.` : "Working.");
        }
        if (s.screen === "ready" || s.screen === "playing") result = "ok";
        else if (s.screen === "error") result = s.status || "error";
        else if (s.screen === "landing" && Date.now() - lastChange > 8000) {
          await run(`document.getElementById("play")?.click()`, true);
          lastChange = Date.now();
        } else if (Date.now() - lastChange > 240000) result = "it stopped making progress";
      }
      if (result === "ok") done.push(map.name);
      else if (result) failed.push(`${map.name} (${result})`);
    }
    installing = false;
    const finished = Boolean(win) && !cancelled;
    tell({ t: "install", finished: true, complete: finished && !failed.length, done, failed });
    if (finished) {
      try {
        await wc.loadURL(route(ZOMBIES_HOME));
      } catch {}
      banner(failed.length ? `Installed ${done.length} of ${maps.length} maps. Not finished: ${failed.join(", ")}.` : `All ${maps.length} maps are installed. Pick one and play.`);
      setTimeout(() => run(`document.getElementById("solo-install")?.remove()`), 12000);
    }
  }

  if (config.install) install();
  else win.loadURL(route(config.url));
}
