#!/usr/bin/env node
// Stands in for a NetQuake-style game: the server answers a join on its main port with a new port per player.
import dgram from "node:dgram";
import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
const log = (line) => fs.appendFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "log.txt"), line + "\n");
const name = args[args.indexOf("+name") + 1] || "?";
const ctl = (...parts) => { const body = Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p + "\0", "latin1") : Buffer.from(p)))); const head = Buffer.alloc(4); head.writeUInt32BE(0x80000000 + body.length + 4); return Buffer.concat([head, body]); };
const data = (text) => Buffer.concat([Buffer.from([0, 0x10, 0, 0]), Buffer.from(text)]);
const connect = args.indexOf("+connect");
if (connect >= 0) {
  const [host, port] = args[connect + 1].split(":");
  const socket = dgram.createSocket("udp4");
  let game = 0;
  socket.on("message", (m, from) => {
    if (m[0] & 0x80) {
      if (m[4] === 0x81 && !game) { game = m.readUInt32LE(5); log(`client accepted on ${game === Number(port) ? "the tunnel port" : "another port " + game}`); }
    } else if (from.port === game) log(`client got ${m.subarray(4)}`);
    else log("client got data from the wrong port");
  });
  setInterval(() => (game ? socket.send(data(`hello from ${name}`), game, host) : socket.send(ctl([0x01], "QUAKE", [3]), Number(port), host)), 250);
} else {
  if (!args.includes("-listen")) { log("server started without -listen"); setInterval(() => {}, 1000); }
  else {
    const main = dgram.createSocket("udp4");
    let map = "";
    let players = 0;
    setTimeout(() => (map = "ndu"), 2500);
    main.on("message", (m, from) => {
      if (!(m[0] & 0x80)) return log("server got data on its main port");
      if (m[4] === 0x02) main.send(ctl([0x83], "127.0.0.1:1", "host", map, [players, 4, 3]), from.port, from.address);
      if (m[4] === 0x01 && map) {
        const own = dgram.createSocket("udp4");
        const number = ++players;
        own.on("message", (d, who) => (who.port === from.port ? own.send(data(`welcome ${d.subarray(4).toString().slice(11)}, you are player ${number}`), who.port, who.address) : log("server got data from a stranger")));
        own.bind(0, "127.0.0.1", () => { const reply = Buffer.alloc(4); reply.writeUInt32LE(own.address().port); main.send(ctl([0x81], reply), from.port, from.address); });
      }
    });
    main.bind(Number(process.env.FAKE_PORT || 26000), "127.0.0.1", () => log(`server ${name} up, coop ${args[args.indexOf("+coop") + 1]}`));
  }
}
