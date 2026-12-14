// Solo Hub updates itself on a Mac: the new app comes down as a zip from this repo's release, is checked
// against the release's own manifest, unpacked beside the old one, and swapped in when the player says so.
// No installer and no dragging. Where the app cannot be replaced (run from the disk image, from a folder the
// player may not write to, or moved aside by macOS) the caller falls back to offering the download.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** The manifest and the zip of a release, if it has both and they are this repo's own. */
export function macAssets(release, repo) {
  const own = (asset) => asset && String(asset.browser_download_url ?? "").startsWith(`https://github.com/${repo}/releases/download/`);
  const assets = release?.assets ?? [];
  const manifest = assets.find((a) => a.name === "mac-update.json");
  const zip = assets.find((a) => /-mac\.zip$/i.test(a.name ?? ""));
  return own(manifest) && own(zip) ? { manifest: manifest.browser_download_url, zip: zip.browser_download_url, name: zip.name } : null;
}

/** What the manifest must say: the version, the zip's name, its size and its SHA-256. */
export function readManifest(text, version, name) {
  let m;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || m.version !== version || m.file !== name) return null;
  if (!/^[a-f0-9]{64}$/.test(String(m.sha256 ?? "")) || !Number.isInteger(m.size) || m.size < 1_000_000 || m.size > 1_500_000_000) return null;
  return { sha256: m.sha256, size: m.size };
}

/** The .app this program runs from, or null if it is not one that can be swapped. */
export function appBundle(execPath = process.execPath) {
  const at = String(execPath).indexOf(".app/Contents/MacOS/");
  if (at < 0) return null;
  const bundle = execPath.slice(0, at + 4);
  if (bundle.includes("/AppTranslocation/") || bundle.startsWith("/Volumes/")) return null;
  return bundle;
}

async function writable(dir) {
  try { await fsp.access(dir, fs.constants.W_OK); return true; } catch { return false; }
}

/** Can this copy of the app be replaced where it stands? */
export async function canSwap(execPath = process.execPath) {
  const bundle = appBundle(execPath);
  return Boolean(bundle) && await writable(path.dirname(bundle)) && await writable(bundle);
}

async function download(url, file, size, sha256) {
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20 * 60 * 1000) });
  if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(file);
  let got = 0;
  try {
    for await (const chunk of res.body) {
      got += chunk.length;
      if (got > size) throw new Error("bigger than the manifest says");
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((r) => out.once("drain", r));
    }
  } finally {
    await new Promise((r) => out.end(r));
  }
  if (got !== size || hash.digest("hex") !== sha256) throw new Error("the download does not match the manifest");
}

/**
 * Fetch `version` and unpack it into `dir`. Resolves to the unpacked .app's path.
 * Nothing of the running app is touched here.
 */
export async function stage({ assets, version, dir, appName }) {
  const res = await fetch(assets.manifest, { redirect: "follow", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`manifest ${res.status}`);
  const manifest = readManifest(await res.text(), version, assets.name);
  if (!manifest) throw new Error("the manifest is not for this release");
  await fsp.rm(dir, { recursive: true, force: true });
  await fsp.mkdir(dir, { recursive: true });
  const zip = path.join(dir, "update.zip"), out = path.join(dir, "app");
  await download(assets.zip, zip, manifest.size, manifest.sha256);
  await fsp.mkdir(out);
  // ditto keeps the bundle's links and its ad hoc signature whole; unzip does not always.
  await run("/usr/bin/ditto", ["-x", "-k", zip, out]);
  await fsp.rm(zip, { force: true });
  const staged = path.join(out, appName);
  const plist = await fsp.readFile(path.join(staged, "Contents", "Info.plist"), "utf8");
  const found = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1];
  if (found !== version) throw new Error(`the zip holds ${found ?? "no version"}, not ${version}`);
  await fsp.access(path.join(staged, "Contents", "MacOS"));
  return staged;
}

const quote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/** The shell script that swaps the app once this process has gone, and opens the new one. */
export function swapScript({ pid, bundle, staged }) {
  const old = `${bundle}.old`;
  return [
    "#!/bin/sh",
    `PID=${Number(pid)}`,
    `APP=${quote(bundle)}`,
    `NEW=${quote(staged)}`,
    `OLD=${quote(old)}`,
    // Wait for the hub to close (up to a minute); never swap under a running app.
    'n=0; while kill -0 "$PID" 2>/dev/null && [ $n -lt 120 ]; do sleep 0.5; n=$((n+1)); done',
    'if kill -0 "$PID" 2>/dev/null; then exit 1; fi',
    'rm -rf "$OLD"',
    'if ! mv "$APP" "$OLD"; then open "$APP"; exit 1; fi',
    // If the new one will not go in, put the old one back: the player is never left without the app.
    'if ! mv "$NEW" "$APP"; then mv "$OLD" "$APP"; open "$APP"; exit 1; fi',
    'xattr -dr com.apple.quarantine "$APP" 2>/dev/null',
    'rm -rf "$OLD"',
    'open "$APP"',
    "",
  ].join("\n");
}

/** Start the swap and return: the caller quits the app straight after. */
export async function swapAndRelaunch({ staged, dir, execPath = process.execPath, pid = process.pid }) {
  const bundle = appBundle(execPath);
  if (!bundle || !(await canSwap(execPath))) throw new Error("this copy of the app cannot be replaced");
  await fsp.access(path.join(staged, "Contents", "MacOS"));
  const script = path.join(dir, "swap.sh");
  await fsp.writeFile(script, swapScript({ pid, bundle, staged }), { mode: 0o700 });
  spawn("/bin/sh", [script], { detached: true, stdio: "ignore" }).unref();
}
