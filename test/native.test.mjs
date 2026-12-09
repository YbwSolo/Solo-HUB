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
fs.writeFileSync(path.join(hostDir, "data", "text.txt"), "my settings");
await installNative({ ...pack, version: "2", keep: ["data/text.txt"] }, hostDir);
assert.equal(fs.readFileSync(path.join(hostDir, "data", "text.txt"), "utf8"), "my settings", "files listed to keep are not overwritten by an update");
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

// A NetQuake-style game: joining gets a new port from the server, which the tunnel has to follow.
{
  fs.copyFileSync("test/fixtures/fake-nq.mjs", path.join(src, "game"));
  execFileSync("python3", ["-I", "-c", "import zipfile,sys\nz=zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED)\nz.write(sys.argv[1],'game')\nz.close()", path.join(src, "game"), zip]);
  const nqBytes = fs.readFileSync(zip);
  const nqServer = http.createServer((req, res) => res.writeHead(200).end(nqBytes));
  await new Promise((r) => nqServer.listen(0, "127.0.0.1", r));
  process.env.SOLO_NATIVE_BASE = `http://127.0.0.1:${nqServer.address().port}/`;
  process.env.FAKE_PORT = "26077";
  const nq = nativePackage({ native: { version: "1", tunnel: "netquake", hostPort: 26077, args: ["+name", "{name}"], hostArgs: ["-listen", "4", "+coop", "1"], joinArgs: ["+connect", "127.0.0.1:{port}"],
    [process.platform]: { url: `${process.env.SOLO_NATIVE_BASE}nq.zip`, sha256: crypto.createHash("sha256").update(nqBytes).digest("hex"), size: nqBytes.length, exe: "game" } } }, "a/b");
  const dirs = [path.join(tmp, "nq-host", "g"), path.join(tmp, "nq-a", "g"), path.join(tmp, "nq-b", "g")];
  for (const dir of dirs) await installNative(nq, dir);
  const procs = [launchNative(nq, dirs[0], { name: "Shay", host: true })];
  const guests = {};
  const seen = [];
  const nqHost = createTunnelHost({ port: 26077, protocol: "netquake", send: (seat, data) => guests[seat]?.packet(data), onUp: (up, info) => seen.push({ up, ...info }) });
  await until(() => /server Shay up, coop 1/.test(read(dirs[0])));
  await new Promise((r) => setTimeout(r, 1800));
  assert.equal(seen.length, 0, "a host sitting in the menu is not offered to the party");
  await until(() => seen[0]?.up && seen[0].map === "ndu");
  for (const [seat, who] of [[2, "David"], [3, "Kai"]]) {
    guests[seat] = await createTunnelGuest({ protocol: "netquake", send: (data) => nqHost.packet(seat, data) });
    procs.push(launchNative(nq, dirs[seat - 1], { name: who, port: guests[seat].port, join: true }));
  }
  await until(() => /client got welcome David, you are player/.test(read(dirs[1])) && /client got welcome Kai, you are player/.test(read(dirs[2])));
  for (const dir of dirs) assert.ok(!/wrong port|stranger|main port/.test(read(dir)), read(dir));
  assert.match(read(dirs[1]), /client accepted on the tunnel port/);
  await until(() => seen.at(-1).players === 2);
  console.log("netquake tunnel ok:", read(dirs[1]).trim().split("\n").slice(0, 2).join(" | "), "| host shows", JSON.stringify(seen.at(-1)));
  nqHost.close();
  for (const g of Object.values(guests)) g.close();
  for (const p of procs) p.kill();
  nqServer.close();
}
server.close();
console.log("native ok");
