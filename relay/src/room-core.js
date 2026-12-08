export const PROTOCOL = 1;
export const MAX_PLAYERS = 8;
export const MAX_FRAME = 400000;
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{5}$/;
export const CLOSE = { replaced: 4001, noRoom: 4004, full: 4005, taken: 4009, kicked: 4010, bad: 4003 };

const cleanName = (text) => String(text ?? "").replace(/[^\p{L}\p{N} _.\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16) || "Player";
const cleanUid = (text) => (/^[a-z0-9]{8,32}$/.test(String(text ?? "")) ? String(text) : null);
const publicView = (att) => ({ seat: att.seat, name: att.name, meta: att.meta ?? {} });

export class RoomCore {
  constructor(io) {
    this.io = io;
  }

  others(peer) {
    return this.io.peers().filter((p) => p !== peer && p.att && p.att.seat);
  }

  control(peer, message) {
    peer.send("$|" + JSON.stringify(message));
  }

  broadcast(message, except) {
    const text = "$|" + JSON.stringify(message);
    for (const p of this.others(except)) p.send(text);
  }

  connect(peer, query) {
    const uid = cleanUid(query.uid);
    const mode = query.mode === "create" ? "create" : "join";
    if (!uid || Number(query.v ?? PROTOCOL) !== PROTOCOL) return this.refuse(peer, "bad_request", CLOSE.bad);
    let others = this.others(peer);
    const previous = others.find((p) => p.att.uid === uid);
    let seat = 0;
    let host = false;
    if (previous) {
      seat = previous.att.seat;
      host = previous.att.host;
      previous.setAtt({ ...previous.att, seat: 0, replaced: true });
      this.control(previous, { t: "error", code: "replaced" });
      previous.close(CLOSE.replaced, "replaced");
      others = others.filter((p) => p !== previous);
    } else {
      if (mode === "join" && others.length === 0) return this.refuse(peer, "no_room", CLOSE.noRoom);
      if (mode === "create" && others.length > 0) return this.refuse(peer, "taken", CLOSE.taken);
      if (others.length >= MAX_PLAYERS) return this.refuse(peer, "full", CLOSE.full);
      const used = new Set(others.map((p) => p.att.seat));
      for (seat = 1; used.has(seat); seat += 1);
      host = others.length === 0;
      if (host) this.io.setData(null);
    }
    peer.setAtt({ seat, uid, host, name: cleanName(query.name), meta: {} });
    const hostPeer = host ? peer : others.find((p) => p.att.host);
    this.control(peer, {
      t: "welcome",
      v: PROTOCOL,
      you: seat,
      host: hostPeer ? hostPeer.att.seat : seat,
      players: [peer, ...others].map((p) => publicView(p.att)).sort((a, b) => a.seat - b.seat),
      room: this.io.getData(),
    });
    this.broadcast({ t: "join", p: publicView(peer.att), again: Boolean(previous) }, peer);
  }

  refuse(peer, code, closeCode) {
    this.control(peer, { t: "error", code });
    peer.close(closeCode, code);
  }

  disconnect(peer) {
    const att = peer.att;
    if (!att || !att.seat) return;
    peer.setAtt({ ...att, seat: 0 });
    const others = this.others(peer);
    if (others.length === 0) {
      this.io.setData(null);
      return;
    }
    let host = others.find((p) => p.att.host);
    if (!host) {
      host = others.reduce((a, b) => (a.att.seat < b.att.seat ? a : b));
      host.setAtt({ ...host.att, host: true });
    }
    this.broadcast({ t: "leave", seat: att.seat, host: host.att.seat }, peer);
  }

  message(peer, text) {
    const att = peer.att;
    if (!att || !att.seat || typeof text !== "string") return;
    if (text === "ping") return peer.send("pong");
    if (text.length > MAX_FRAME) return;
    const cut = text.indexOf("|");
    if (cut < 1 || cut > 3) return;
    const to = text.slice(0, cut);
    if (to === "$") return this.command(peer, text.slice(cut + 1));
    const frame = att.seat + text.slice(cut);
    const others = this.others(peer);
    if (to === "*") {
      for (const p of others) p.send(frame);
    } else if (to === "h") {
      const host = others.find((p) => p.att.host);
      if (host) host.send(frame);
    } else {
      const seat = Number(to);
      const target = others.find((p) => p.att.seat === seat);
      if (target) target.send(frame);
    }
  }

  command(peer, body) {
    let m;
    try {
      m = JSON.parse(body);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    const att = peer.att;
    if (m.t === "meta" && m.meta && typeof m.meta === "object") {
      const meta = { ...att.meta, ...m.meta };
      if (JSON.stringify(meta).length > 900) return;
      const name = m.name === undefined ? att.name : cleanName(m.name);
      peer.setAtt({ ...att, meta, name });
      this.broadcast({ t: "meta", seat: att.seat, name, meta }, null);
    } else if (m.t === "room" && att.host) {
      if (JSON.stringify(m.data ?? null).length > 16000) return;
      this.io.setData(m.data ?? null);
      this.broadcast({ t: "room", data: m.data ?? null }, null);
    } else if (m.t === "kick" && att.host) {
      const target = this.others(peer).find((p) => p.att.seat === Number(m.seat));
      if (!target) return;
      this.control(target, { t: "error", code: "kicked" });
      this.disconnect(target);
      target.close(CLOSE.kicked, "kicked");
    }
  }
}

export function randomCode(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  return Array.from(random(5), (b) => CODE_ALPHABET[b & 31]).join("");
}
