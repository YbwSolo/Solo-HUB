import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const cleanName = (text) => String(text ?? "").replace(/[^\p{L}\p{N} _.\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16) || "Player";
const cleanCode = (text) => String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
export const codeFor = (uid) => Array.from(crypto.createHash("sha256").update(`solo:${uid}`).digest().subarray(0, 8), (b) => ALPHABET[b & 31]).join("");

export function createSocial(file) {
  let users = {};
  try {
    users = JSON.parse(fs.readFileSync(file, "utf8")).users ?? {};
  } catch {}
  const online = new Map();
  const status = new Map();
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(`${file}.tmp`, JSON.stringify({ users }));
        fs.renameSync(`${file}.tmp`, file);
      } catch {}
    }, 400);
  };
  const user = (code) => (users[code] ||= { name: "Player", friends: [], incoming: [], inbox: [] });
  const isOnline = (code) => (online.get(code)?.size ?? 0) > 0;
  const card = (code) => ({ code, name: users[code]?.name ?? "Player", online: isOnline(code), status: isOnline(code) ? status.get(code) ?? "" : "" });
  const tell = (code, message) => {
    const text = JSON.stringify(message);
    for (const socket of online.get(code) ?? []) if (socket.readyState === 1) socket.send(text);
  };
  const presence = (code) => {
    for (const friend of users[code]?.friends ?? []) tell(friend, { t: "presence", ...card(code) });
  };

  function connect(socket, query) {
    const uid = String(query.uid ?? "");
    if (!/^[a-z0-9]{8,32}$/.test(uid)) return socket.close(4003, "bad_request");
    const me = codeFor(uid);
    const mine = user(me);
    mine.name = cleanName(query.name);
    if (!online.has(me)) online.set(me, new Set());
    online.get(me).add(socket);
    save();
    const reply = (message) => socket.readyState === 1 && socket.send(JSON.stringify(message));
    reply({ t: "hello", code: me, name: mine.name, friends: mine.friends.map(card), requests: mine.incoming.map(card), inbox: mine.inbox });
    mine.inbox = [];
    presence(me);

    socket.on("message", (data, binary) => {
      if (binary) return;
      const text = data.toString();
      if (text === "ping") return socket.send("pong");
      if (text.length > 4000) return;
      let m;
      try {
        m = JSON.parse(text);
      } catch {
        return;
      }
      if (!m || typeof m !== "object") return;
      const other = cleanCode(m.code ?? m.to);
      const theirs = users[other];
      if (m.t === "name") {
        mine.name = cleanName(m.name);
        presence(me);
        save();
      } else if (m.t === "status") {
        status.set(me, String(m.status ?? "").slice(0, 40));
        presence(me);
      } else if (m.t === "add") {
        if (!theirs || other === me) return reply({ t: "error", code: other === me ? "self" : "no_user" });
        if (mine.friends.includes(other)) return reply({ t: "error", code: "already" });
        if (mine.incoming.includes(other)) return befriend(other);
        if (!theirs.incoming.includes(me) && theirs.incoming.length < 50) {
          theirs.incoming.push(me);
          tell(other, { t: "request", from: card(me) });
        }
        reply({ t: "sent", to: card(other) });
        save();
      } else if (m.t === "accept" && mine.incoming.includes(other)) {
        befriend(other);
      } else if (m.t === "decline") {
        mine.incoming = mine.incoming.filter((c) => c !== other);
        save();
      } else if (m.t === "remove" && theirs) {
        mine.friends = mine.friends.filter((c) => c !== other);
        theirs.friends = theirs.friends.filter((c) => c !== me);
        tell(other, { t: "removed", code: me });
        tell(me, { t: "removed", code: other });
        save();
      } else if (m.t === "dm" && theirs && mine.friends.includes(other)) {
        const message = { t: "dm", from: me, text: String(m.text ?? "").slice(0, 500), at: Date.now() };
        if (!message.text) return;
        if (isOnline(other)) tell(other, message);
        else {
          theirs.inbox.push(message);
          if (theirs.inbox.length > 100) theirs.inbox.shift();
          save();
        }
      } else if (m.t === "invite" && theirs && mine.friends.includes(other)) {
        if (!isOnline(other)) return reply({ t: "error", code: "offline" });
        tell(other, { t: "invite", from: me, party: String(m.party ?? "").slice(0, 120), game: String(m.game ?? "").slice(0, 40) });
      }
    });

    function befriend(other) {
      const theirs = user(other);
      mine.incoming = mine.incoming.filter((c) => c !== other);
      theirs.incoming = theirs.incoming.filter((c) => c !== me);
      if (!mine.friends.includes(other) && mine.friends.length < 200) mine.friends.push(other);
      if (!theirs.friends.includes(me) && theirs.friends.length < 200) theirs.friends.push(me);
      tell(me, { t: "friend", friend: card(other) });
      tell(other, { t: "friend", friend: card(me) });
      save();
    }

    socket.on("close", () => {
      online.get(me)?.delete(socket);
      if (!isOnline(me)) {
        online.delete(me);
        status.delete(me);
        presence(me);
      }
    });
  }

  return { connect };
}
