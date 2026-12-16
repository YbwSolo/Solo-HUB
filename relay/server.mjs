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

// Runaway's Community maps (maps.mjs, with the game's own rules in maps-clean.mjs): on unless RUNAWAY_MAPS=0 (Shay's choice, 16 December 2026).
let maps = null;
try {
  const [{ createMaps }, rules] = await Promise.all([import("./maps.mjs"), import("./maps-clean.mjs")]);
  maps = createMaps(process.env.MAPS_DIR || fileURLToPath(new URL("./data/maps", import.meta.url)), rules);
} catch {
  console.log("Community maps files not found: they arrive with the next update.");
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

const inkRooms = new Map();
// A short, plain piece of text from a player, for showing to other players.
const inkText = (value, max) => String(value ?? "").replace(/[^\p{L}\p{N} ._'&!?:+-]/gu, "").trim().slice(0, max);

// The public games: rooms whose host chose to be listed, that have a place free.
function inkPublicRooms() {
  const rooms = [];
  for (const room of inkRooms.values()) {
    if (!room.info?.public || room.guests.size >= 3 || room.host?.readyState !== 1) continue;
    rooms.push({ code: room.code, name: room.info.name, mode: room.info.mode, map: room.info.map, started: room.info.started, players: 1 + room.guests.size, max: 4 });
  }
  return rooms.slice(0, 40);
}

// A party that moves (Runaway, from 0.74.0; Shay's yes of 16 December 2026): a host that makes its room with a
// `hostkey` may leave and come back with the same code and key within PARTY_GRACE (its page moving from one way of
// playing to another); meanwhile the guests stay in the room. A room made without one closes with its host, as before.
const PARTY_GRACE = 20000;
const HOSTKEY = /^[a-z0-9]{16,40}$/;
function joinInk(ws, requested, list, hostkey) {
  const key = typeof hostkey === "string" && HOSTKEY.test(hostkey) ? hostkey : "";
  const say = (socket, message) => {
    if (socket?.readyState === 1) socket.send(typeof message === "string" ? message : JSON.stringify(message));
  };
  // Just looking: the list of public games, and goodbye.
  if (list) {
    say(ws, { t: "rooms", rooms: inkPublicRooms() });
    return ws.close();
  }
  let room;
  let id;
  const back = requested && key ? inkRooms.get(String(requested).toUpperCase()) : null;
  if (back && back.key === key && !back.host) {
    // The host, back: the same room, and everyone still in it.
    clearTimeout(back.gone);
    back.host = ws; room = back; id = 0;
    say(ws, { t: "room", code: room.code, you: "host", id: 0 });
    for (const [guest, socket] of room.guests) { say(ws, { t: "peer", joined: true, id: guest }); say(socket, { t: "peer", joined: true, id: 0, back: true }); }
  } else if (requested) {
    const code = String(requested).toUpperCase();
    room = inkRooms.get(code);
    if (!room) {
      say(ws, { t: "error", reason: "That game was not found. Ask for a new link." });
      return ws.close();
    }
    id = [1, 2, 3].find((n) => !room.guests.has(n));
    if (id === undefined) {
      say(ws, { t: "error", reason: "That game is full (four players)." });
      return ws.close();
    }
    room.guests.set(id, ws);
    say(ws, { t: "room", code, you: "guest", id });
    say(room.host, { t: "peer", joined: true, id });
    say(ws, { t: "peer", joined: true, id: 0 });
  } else {
    let code = "";
    do {
      code = Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
    } while (inkRooms.has(code));
    room = { code, host: ws, guests: new Map(), key };
    inkRooms.set(code, room);
    id = 0;
    say(ws, { t: "room", code, you: "host", id: 0 });
  }
  ws.on("message", (data, binary) => {
    if (binary) return;
    const text = data.toString();
    if (id !== 0) {
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (!message || typeof message !== "object") return;
      message.from = id;
      // (While a moving host is away, what is said to it is lost: a guest says hello again when it is back.)
      return say(room.host, message);
    }
    // A party's host leaving for good (not moving): the room closes with it, as any other.
    if (text === '{"t":"bye"}') { room.key = ""; return; }
    // The host describing its game for the public list (or taking it off): kept here, not passed on.
    if (text.startsWith('{"t":"lobby"')) {
      try {
        const info = JSON.parse(text);
        room.info = { public: info.public === true, name: inkText(info.name, 24) || "Game", mode: inkText(info.mode, 24), map: inkText(info.map, 24), started: info.started === true };
      } catch {
        // Not a description: ignore it.
      }
      return;
    }
    let to;
    let skip;
    if (text.includes('"to":') || text.includes('"skip":')) {
      try {
        const message = JSON.parse(text);
        to = message.to;
        skip = message.skip;
      } catch {
        return;
      }
    }
    if (typeof to === "number") return say(room.guests.get(to), text);
    for (const [guest, socket] of room.guests) if (guest !== skip) say(socket, text);
  });
  ws.on("close", () => {
    if (id === 0 && room.host !== ws) return;
    if (id === 0 && room.key) {
      // A party's host: the room waits for it to come back.
      room.host = null;
      room.gone = setTimeout(() => {
        if (room.host) return;
        for (const guest of room.guests.values()) { say(guest, { t: "peer", joined: false, id: 0, hostLeft: true }); guest.close(); }
        inkRooms.delete(room.code);
      }, PARTY_GRACE);
    } else if (id === 0) {
      for (const guest of room.guests.values()) {
        say(guest, { t: "peer", joined: false, id: 0, hostLeft: true });
        guest.close();
      }
      inkRooms.delete(room.code);
    } else if (room.guests.get(id) === ws) {
      room.guests.delete(id);
      say(room.host, { t: "peer", joined: false, id });
    }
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
  if (url.pathname === "/health") return res.writeHead(200, cors).end(JSON.stringify({ ok: true, solo: 1, social: true, coop: true, zombies: Boolean(zombies), protocol: zombies?.PROTOCOL_VERSION ?? 3 }));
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
  if (url.pathname === "/maps") return maps ? maps.connect(socket, Object.fromEntries(url.searchParams), req.socket.remoteAddress ?? "") : socket.close(4003, "bad_request");
  if (url.pathname === "/coop") return joinInk(socket, url.searchParams.get("room"), url.searchParams.has("list"), url.searchParams.get("hostkey"));
  if (url.pathname === "/hub/social") socket.social = true;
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
// Pick up relay updates on its own: when GitHub has a newer copy and nobody is in a game, stop, and the
// start script fetches the new files and starts again. Set RELAY_AUTO_UPDATE=0 to turn this off.
if (process.env.RELAY_AUTO_UPDATE !== "0") {
  const RAW = "https://raw.githubusercontent.com/YbwSolo/Solo-HUB/main/relay/";
  const check = async () => {
    try {
      if ([...wss.clients].some((socket) => !socket.social)) return;
      for (const file of ["server.mjs", "social.mjs", "src/room-core.js", "maps.mjs", "maps-clean.mjs"]) {
        const res = await fetch(`${RAW}${file}?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) return;
        const local = await fs.promises.readFile(new URL(`./${file}`, import.meta.url), "utf8").catch(() => null);
        // (A file this copy does not have yet is a newer copy too: the start script fetches it.)
        if (local === null) {
          console.log(`${file} is new. Restarting to pick it up.`);
          process.exit(0);
        }
        if ((await res.text()).replace(/\r\n/g, "\n") !== local.replace(/\r\n/g, "\n")) {
          if ([...wss.clients].some((socket) => !socket.social)) return;
          console.log(`A newer ${file} is available. Restarting to pick it up.`);
          process.exit(0);
        }
      }
    } catch {}
  };
  setInterval(check, 30 * 60 * 1000).unref();
}
server.listen(PORT, "0.0.0.0", () => console.log(`Solo Hub relay listening on port ${PORT}${tls ? " (TLS)" : ""}. Zombies relay: ${zombies ? "on" : "off"}.`));
