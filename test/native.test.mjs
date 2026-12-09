import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { nativePackage, installNative, installedNative, launchNative, unzip, createTunnelHost, createTunnelGuest } from "../main/native.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "solo-native-"));
const src = path.join(tmp, "src");
fs.mkdirSync(path.join(src, "data"), { recursive: true });
fs.copyFileSync("test/fixtures/fake-game.mjs", path.join(src, "game"));
fs.chmodSync(path.join(src, "game"), 0o755);
fs.writeFileSync(path.join(src, "data", "big.bin"), crypto.randomBytes(300000));
fs.writeFileSync(path.join(src, "data", "text.txt"), "hello ".repeat(5000));
const zip = path.join(tmp, "fake.zip");
execFileSync("python3", ["-I", "-c", `
import zipfile, os, sys
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for root, dirs, files in os.walk(src):
        for f in files:
            p = os.path.join(root, f)
            z.write(p, os.path.relpath(p, src))
with zipfile.ZipFile(out + ".evil", "w") as z:
    z.writestr("../escaped.txt", "no")
`, src, zip]);
const bytes = fs.readFileSync(zip);
const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
const server = http.createServer((req, res) => res.writeHead(200).end(bytes));
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
process.env.SOLO_NATIVE_BASE = base;
process.env.FAKE_PORT = "27778";

const meta = (over = {}) => ({ native: { version: "1", args: ["+name", "{name}"], joinArgs: ["+connect", "127.0.0.1:{port}"], hostPort: 27778, [process.platform]: { url: `${base}fake.zip`, sha256, size: bytes.length, exe: "game", ...over } } });
assert.equal(nativePackage(meta({ url: "https://example.com/fake.zip" }), "a/b"), null, "packages from elsewhere are refused");
assert.equal(nativePackage(meta({ exe: "../game" }), "a/b"), null, "an exe outside the folder is refused");
const pack = nativePackage(meta(), "a/b");
assert.ok(pack);

await assert.rejects(unzip(`${zip}.evil`, path.join(tmp, "evil")), /outside/);
assert.ok(!fs.existsSync(path.join(tmp, "escaped.txt")));
await assert.rejects(installNative({ ...pack, sha256: "0".repeat(64) }, path.join(tmp, "bad")), /checksum/);
assert.ok(!fs.existsSync(path.join(tmp, "bad")));

const phases = new Set();
const hostDir = path.join(tmp, "host", "fake");
await installNative(pack, hostDir, { onProgress: (p) => phases.add(p.phase) });
assert.deepEqual([...phases].sort(), ["download", "unpack"]);
assert.equal((await installedNative(hostDir)).version, "1");
assert.deepEqual(fs.readFileSync(path.join(hostDir, "data", "big.bin")), fs.readFileSync(path.join(src, "data", "big.bin")));
fs.writeFileSync(path.join(hostDir, "data", "my-map.bsp"), "mine");
await installNative({ ...pack, version: "2" }, hostDir);
assert.equal((await installedNative(hostDir)).version, "2");
assert.equal(fs.readFileSync(path.join(hostDir, "data", "my-map.bsp"), "utf8"), "mine", "the player's own files survive an update");
console.log("install, update and checks ok");

const guestDir = path.join(tmp, "guest", "fake");
await installNative(pack, guestDir);
const children = [launchNative(pack, hostDir, { name: "Shay" })];
let guest;
const ups = [];
const host = createTunnelHost({ port: 27778, send: (seat, data) => seat === 2 && guest.packet(data), onUp: (up) => ups.push(up) });
const until = async (fn, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("timed out: " + fn);
};
await until(() => ups[0] === true);
guest = await createTunnelGuest({ send: (data) => host.packet(2, data) });
children.push(launchNative(pack, guestDir, { name: "David", port: guest.port, join: true }));
const read = (dir) => (fs.existsSync(path.join(dir, "log.txt")) ? fs.readFileSync(path.join(dir, "log.txt"), "utf8") : "");
await until(() => /client got welcome David, you are player 1/.test(read(guestDir)));
console.log("tunnel ok:", read(guestDir).split("\n")[1]);
children[0].kill();
await until(() => ups.at(-1) === false, 12000);
console.log("host going away is noticed");
host.close();
guest.close();
children[1].kill();
server.close();
console.log("native ok");
