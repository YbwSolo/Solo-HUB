#!/usr/bin/env node
// Stands in for a native game in tests: a UDP server when started plain, a client when told to connect.
import dgram from "node:dgram";
import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
const log = (line) => fs.appendFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "log.txt"), line + "\n");
const name = args[args.indexOf("+name") + 1] || "?";
const socket = dgram.createSocket("udp4");
const connect = args.indexOf("+connect");
if (connect >= 0) {
  const [host, port] = args[connect + 1].split(":");
  log(`client ${name} -> ${host}:${port}`);
  socket.on("message", (data) => log(`client got ${data}`));
  setInterval(() => socket.send(`hello from ${name}`, Number(port), host), 200);
} else {
  const seen = new Set();
  socket.on("message", (data, from) => {
    if (data[0] === 255) return socket.send(Buffer.concat([Buffer.from([255, 255, 255, 255]), Buffer.from("n\\hostname\\fake")]), from.port, from.address);
    seen.add(from.port);
    socket.send(`welcome ${data.toString().slice(11)}, you are player ${seen.size}`, from.port, from.address);
  });
  socket.bind(Number(process.env.FAKE_PORT || 27777), "127.0.0.1", () => log(`server ${name} up`));
}
