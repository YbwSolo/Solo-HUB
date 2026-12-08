import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { RoomCore, CODE_PATTERN, MAX_FRAME } from "./src/room-core.js";
import { createSocial } from "./social.mjs";

const PORT = Number(process.env.PORT || process.argv[2] || 8080);
const ALLOWED = String(process.env.ALLOWED_ORIGINS || "https://vel.gg").split(",").map((o) => o.trim()).filter(Boolean);

let zombies = null;
try {
  zombies = await import("./src/bo1/protocol.js");
} catch {
  console.log("Zombies relay files not found. Run: node ../scripts/fetch-zombies.mjs relay");
}

const social = createSocial(process.env.SOCIAL_FILE || fileURLToPath(new URL("./data/social.json", import.meta.url)));
const soloRooms = new Map();
function soloRoom(code) {
  let room = soloRooms.get(code);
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
    soloRooms.set(code, room);
  }
  return room;
}

function joinSolo(socket, code, query) {
  const room = soloRoom(code);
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
  room.core.connect(peer, query);
  socket.on("message", (data, binary) => {
    if (!binary) room.core.message(peer, data.toString());
  });
  socket.on("close", () => {
    room.core.disconnect(peer);
    room.peers.delete(peer);
    if (room.peers.size === 0) soloRooms.delete(code);
  });
}

const zRooms = new Map();
const sendJson = (socket, message) => {
  if (socket?.readyState === 1) socket.send(JSON.stringify(message));
};

function joinZombies(socket, name, role, guestId) {
  const Z = zombies;
  let room = zRooms.get(name);
  if (!room) zRooms.set(name, (room = { host: null, guests: new Map(), remembered: {} }));
  let seat = 0;
  if (role === "guest") {
    const taken = new Set([...room.guests].filter(([, g]) => g.guestId !== guestId).map(([s]) => s));
    seat = room.remembered[guestId];
    if (!seat || taken.has(seat)) {
      const reserved = new Set(Object.values(room.remembered));
      const free = [];
      for (let s = 1; s <= Z.MAX_GUESTS; s += 1) if (!taken.has(s)) free.push(s);
      seat = free.find((s) => !reserved.has(s)) ?? free[0] ?? 0;
    }
    if (!seat) {
      sendJson(socket, { t: "error", code: "room_full" });
      return socket.close(4004, "Room full");
    }
    for (const [id, s] of Object.entries(room.remembered)) if (s === seat && id !== guestId) delete room.remembered[id];
    room.remembered[guestId] = seat;
  }
  const old = role === "host" ? room.host : room.guests.get(seat);
  if (old) {
    old.replaced = true;
    sendJson(old, { t: "error", code: "replaced" });
    old.close(4001, "Replaced by a new connection");
  }
  socket.guestId = guestId;
  if (role === "host") {
    room.host = socket;
    sendJson(socket, { t: "welcome", v: Z.PROTOCOL_VERSION, role, guests: [...room.guests.keys()].sort() });
    for (const guest of room.guests.values()) sendJson(guest, { t: "peer", present: true });
  } else {
    room.guests.set(seat, socket);
    sendJson(socket, { t: "welcome", v: Z.PROTOCOL_VERSION, role, seat, peer: Boolean(room.host) });
    sendJson(room.host, { t: "peer", seat, present: true });
  }

  socket.on("message", (data, binary) => {
    if (!binary) {
      const text = data.toString();
      if (text.length > Z.MAX_TEXT_BYTES) return socket.close(1009, "Text frame too large");
      const message = Z.parseControl(text);
      if (!Z.isPeerMessage(message)) return sendJson(socket, { t: "error", code: "bad_message" });
      if (role === "guest") sendJson(room.host, { ...message, from: seat });
      else if (message.to === undefined) for (const guest of room.guests.values()) guest.send(text);
      else if (Number.isInteger(message.to)) room.guests.get(message.to)?.send(text);
      return;
    }
    if (data.byteLength > Z.MAX_BINARY_BYTES) return socket.close(1009, "Binary frame too large");
    if (role === "guest") {
      const packets = room.host?.readyState === 1 ? Z.decodePackets(data) : null;
      if (packets) room.host.send(Z.encodeSeatPackets(packets.map((packet) => ({ seat, packet }))));
      return;
    }
    const items = Z.decodeSeatPackets(data);
    if (!items) return;
    const perSeat = new Map();
    for (const item of items) {
      if (!perSeat.has(item.seat)) perSeat.set(item.seat, []);
      perSeat.get(item.seat).push(item.packet);
    }
    for (const [to, packets] of perSeat) {
      const guest = room.guests.get(to);
      if (guest?.readyState === 1) guest.send(Z.encodePackets(packets));
    }
  });
  socket.on("close", () => {
    if (socket.replaced) return;
    if (role === "host") {
      if (room.host === socket) room.host = null;
      for (const guest of room.guests.values()) sendJson(guest, { t: "peer", present: false });
    } else {
      if (room.guests.get(seat) === socket) room.guests.delete(seat);
      sendJson(room.host, { t: "peer", seat, present: false });
    }
    if (!room.host && room.guests.size === 0) zRooms.delete(name);
  });
}

function handler(req, res) {
  const url = new URL(req.url, "http://relay");
  const origin = req.headers.origin;
  const cors = { "content-type": "application/json", "access-control-allow-origin": origin && ALLOWED.includes(origin) ? origin : "*", vary: "Origin" };
  if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
  if (url.pathname === "/health") return res.writeHead(200, cors).end(JSON.stringify({ ok: true, solo: 1, social: true, zombies: Boolean(zombies), protocol: zombies?.PROTOCOL_VERSION ?? 3 }));
  if (url.pathname === "/usage") {
    const now = new Date();
    const resetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
    return res.writeHead(200, cors).end(JSON.stringify({ day: now.toISOString().slice(0, 10), requests: 0, limit: 0, fraction: 0, resetsAt, estimate: true }));
  }
  res.writeHead(url.pathname.startsWith("/v1/rooms/") || url.pathname.startsWith("/hub/room/") ? 426 : 404, cors).end(JSON.stringify({ error: "not_found" }));
}

const tls = process.env.TLS_CERT && process.env.TLS_KEY;
const server = tls ? https.createServer({ cert: fs.readFileSync(process.env.TLS_CERT), key: fs.readFileSync(process.env.TLS_KEY) }, handler) : http.createServer(handler);
const wss = new WebSocketServer({ server, maxPayload: MAX_FRAME + 1024 });
wss.on("connection", (socket, req) => {
  socket.on("error", () => {});
  const url = new URL(req.url, "http://relay");
  if (url.pathname === "/hub/social") return social.connect(socket, Object.fromEntries(url.searchParams));
  const solo = url.pathname.match(/^\/hub\/room\/([A-Z0-9]+)$/);
  if (solo && CODE_PATTERN.test(solo[1])) return joinSolo(socket, solo[1], Object.fromEntries(url.searchParams));
  const z = url.pathname.match(/^\/v1\/rooms\/([^/]+)$/);
  if (z && zombies) {
    const origin = req.headers.origin;
    const room = decodeURIComponent(z[1]);
    const role = url.searchParams.get("role");
    const guestId = role === "guest" ? url.searchParams.get("id") ?? "" : "";
    const ok =
      (!origin || ALLOWED.includes(origin)) &&
      zombies.ROOM_ID_PATTERN.test(room) &&
      zombies.ROLES.includes(role) &&
      Number(url.searchParams.get("v") ?? zombies.PROTOCOL_VERSION) === zombies.PROTOCOL_VERSION &&
      (role === "host" || zombies.GUEST_ID_PATTERN.test(guestId));
    if (ok) return joinZombies(socket, room, role, guestId);
  }
  socket.close(4003, "bad_request");
});
server.listen(PORT, "0.0.0.0", () => console.log(`Solo Hub relay listening on port ${PORT}${tls ? " (TLS)" : ""}. Zombies relay: ${zombies ? "on" : "off"}.`));
