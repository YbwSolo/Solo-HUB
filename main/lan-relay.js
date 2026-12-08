import http from "node:http";
import os from "node:os";
import { WebSocketServer } from "ws";
import { RoomCore, CODE_PATTERN, MAX_FRAME } from "../relay/src/room-core.js";

export class LanRelay {
  constructor() {
    this.server = null;
    this.rooms = new Map();
    this.port = 0;
  }

  get running() {
    return Boolean(this.server);
  }

  room(code) {
    let room = this.rooms.get(code);
    if (!room) {
      const peers = new Set();
      room = { peers, data: null };
      room.core = new RoomCore({
        peers: () => [...peers],
        getData: () => room.data,
        setData: (value) => {
          room.data = value;
        },
      });
      this.rooms.set(code, room);
    }
    return room;
  }

  start(port = 7777) {
    if (this.server) return Promise.resolve(this.port);
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        res.writeHead(req.url === "/health" ? 200 : 404, { "content-type": "application/json", "access-control-allow-origin": "*" });
        res.end(JSON.stringify(req.url === "/health" ? { ok: true, solo: 1, lan: true } : { error: "not_found" }));
      });
      const wss = new WebSocketServer({ server, maxPayload: MAX_FRAME + 1024 });
      wss.on("connection", (socket, req) => {
        const url = new URL(req.url, "http://lan");
        const match = url.pathname.match(/^\/hub\/room\/([A-Z0-9]+)$/);
        if (!match || !CODE_PATTERN.test(match[1])) return socket.close(4003, "bad_room");
        const code = match[1];
        const room = this.room(code);
        const peer = {
          att: null,
          setAtt(value) {
            this.att = value;
          },
          send(text) {
            if (socket.readyState === 1) socket.send(text);
          },
          close(c, reason) {
            room.peers.delete(peer);
            try {
              socket.close(c, reason);
            } catch {}
          },
        };
        room.peers.add(peer);
        room.core.connect(peer, Object.fromEntries(url.searchParams));
        socket.on("message", (data, binary) => {
          if (!binary) room.core.message(peer, data.toString());
        });
        socket.on("close", () => {
          room.core.disconnect(peer);
          room.peers.delete(peer);
          if (room.peers.size === 0) this.rooms.delete(code);
        });
        socket.on("error", () => {});
      });
      server.once("error", reject);
      server.listen(port, "0.0.0.0", () => {
        this.server = server;
        this.wss = wss;
        this.port = server.address().port;
        resolve(this.port);
      });
    });
  }

  stop() {
    if (!this.server) return;
    for (const client of this.wss.clients) client.terminate();
    this.wss.close();
    this.server.close();
    this.server = null;
    this.rooms.clear();
  }

  addresses() {
    const out = [];
    for (const list of Object.values(os.networkInterfaces())) {
      for (const net of list ?? []) if (net.family === "IPv4" && !net.internal) out.push(net.address);
    }
    return out;
  }
}
