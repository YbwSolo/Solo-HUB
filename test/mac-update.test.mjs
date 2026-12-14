// The Mac self-update's pieces, run here without a Mac: which release assets it trusts, what a manifest must
// say, which copies of the app it will replace, and the swap script itself (run for real on made-up bundles,
// with stand-ins for macOS's `open` and `xattr`).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { macAssets, readManifest, appBundle, swapScript } from "../main/mac-update.js";

const repo = "YbwSolo/Solo-HUB", base = `https://github.com/${repo}/releases/download/v1.0.14/`;
const release = (assets) => ({ tag_name: "v1.0.14", assets: assets.map(([name, url]) => ({ name, browser_download_url: url })) });
assert.deepEqual(macAssets(release([["Solo-Hub-1.0.14-mac.zip", base + "Solo-Hub-1.0.14-mac.zip"], ["mac-update.json", base + "mac-update.json"], ["Solo-Hub-1.0.14-mac.dmg", base + "x.dmg"]]), repo),
  { manifest: base + "mac-update.json", zip: base + "Solo-Hub-1.0.14-mac.zip", name: "Solo-Hub-1.0.14-mac.zip" });
assert.equal(macAssets(release([["Solo-Hub-1.0.14-mac.zip", base + "a.zip"]]), repo), null, "no manifest, no self-update");
assert.equal(macAssets(release([["Solo-Hub-1.0.14-mac.zip", "https://example.com/a.zip"], ["mac-update.json", base + "mac-update.json"]]), repo), null, "a zip from anywhere else is refused");

const sha = "a".repeat(64), good = { version: "1.0.14", file: "Solo-Hub-1.0.14-mac.zip", sha256: sha, size: 180_000_000 };
assert.deepEqual(readManifest(JSON.stringify(good), "1.0.14", good.file), { sha256: sha, size: good.size });
assert.equal(readManifest(JSON.stringify(good), "1.0.15", good.file), null, "a manifest for another version is refused");
assert.equal(readManifest(JSON.stringify({ ...good, file: "other.zip" }), "1.0.14", good.file), null);
assert.equal(readManifest(JSON.stringify({ ...good, sha256: "xyz" }), "1.0.14", good.file), null);
assert.equal(readManifest(JSON.stringify({ ...good, size: 12 }), "1.0.14", good.file), null);
assert.equal(readManifest("not json", "1.0.14", good.file), null);

assert.equal(appBundle("/Applications/Solo Hub.app/Contents/MacOS/Solo Hub"), "/Applications/Solo Hub.app");
assert.equal(appBundle("/Users/a/Desktop/Solo Hub.app/Contents/MacOS/Solo Hub"), "/Users/a/Desktop/Solo Hub.app");
assert.equal(appBundle("/Volumes/Solo Hub 1.0.14/Solo Hub.app/Contents/MacOS/Solo Hub"), null, "run from the disk image: not replaced");
assert.equal(appBundle("/private/var/folders/x/T/AppTranslocation/ABC/d/Solo Hub.app/Contents/MacOS/Solo Hub"), null, "moved aside by macOS: not replaced");
assert.equal(appBundle("/usr/bin/node"), null);

// The swap, for real.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solo mac update "));
const bin = path.join(tmp, "bin"); fs.mkdirSync(bin);
const opened = path.join(tmp, "opened.txt");
fs.writeFileSync(path.join(bin, "open"), `#!/bin/sh\necho "$1" >> ${JSON.stringify(opened)}\n`, { mode: 0o755 });
fs.writeFileSync(path.join(bin, "xattr"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
const make = (dir, version) => { fs.mkdirSync(path.join(dir, "Contents", "MacOS"), { recursive: true }); fs.writeFileSync(path.join(dir, "Contents", "version.txt"), version); };
const swap = async (bundle, staged) => {
  // The hub, about to close. Not a child of this test: a child that has ended still answers `kill -0` until
  // its parent collects it, and this test is busy waiting on the script.
  const pid = Number(spawnSync("/bin/sh", ["-c", "sleep 1.2 >/dev/null 2>&1 & echo $!"]).stdout.toString().trim());
  const script = path.join(tmp, "swap.sh");
  fs.writeFileSync(script, swapScript({ pid, bundle, staged }), { mode: 0o700 });
  const started = Date.now();
  const r = spawnSync("/bin/sh", [script], { env });
  return { code: r.status, waited: Date.now() - started };
};

const bundle = path.join(tmp, "Apps", "Solo Hub's.app"), staged = path.join(tmp, "update", "app", "Solo Hub.app");
make(bundle, "old"); make(staged, "new");
let r = await swap(bundle, staged);
assert.equal(r.code, 0);
assert.ok(r.waited > 800, "it waits for the app to close before touching it");
assert.equal(fs.readFileSync(path.join(bundle, "Contents", "version.txt"), "utf8"), "new", "the new app stands where the old one stood");
assert.ok(!fs.existsSync(`${bundle}.old`) && !fs.existsSync(staged), "nothing is left behind");
assert.equal(fs.readFileSync(opened, "utf8").trim(), bundle, "and it is opened again");

// The new one missing: the old app is put back and opened.
fs.rmSync(opened);
r = await swap(bundle, path.join(tmp, "nowhere", "Solo Hub.app"));
assert.equal(r.code, 1);
assert.equal(fs.readFileSync(path.join(bundle, "Contents", "version.txt"), "utf8"), "new", "a failed swap leaves the app as it was");
assert.equal(fs.readFileSync(opened, "utf8").trim(), bundle);

// An app that never closes is never swapped.
const stuck = Number(spawnSync("/bin/sh", ["-c", "sleep 30 >/dev/null 2>&1 & echo $!"]).stdout.toString().trim());
make(staged, "newer");
fs.writeFileSync(path.join(tmp, "stuck.sh"), swapScript({ pid: stuck, bundle, staged }).replace("-lt 120", "-lt 2"), { mode: 0o700 });
assert.equal(spawnSync("/bin/sh", [path.join(tmp, "stuck.sh")], { env }).status, 1);
assert.equal(fs.readFileSync(path.join(bundle, "Contents", "version.txt"), "utf8"), "new", "the running app was not touched");
process.kill(stuck);
fs.rmSync(tmp, { recursive: true, force: true });
console.log("mac update: ok");
