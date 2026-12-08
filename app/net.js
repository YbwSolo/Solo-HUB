const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => ALPHABET[b & 31]).join("");

const LOCAL = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/;

export function relayWs(input) {
  let text = String(input ?? "").trim();
  if (!text) return "";
  if (!/^[a-z]+:\/\//i.test(text)) text = (LOCAL.test(text) || /:\d+$/.test(text) ? "ws://" : "wss://") + text;
  text = text.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:").replace(/\/+$/, "");
  try {
    const url = new URL(text);
    return ["ws:", "wss:"].includes(url.protocol) ? `${url.protocol}//${url.host}` : "";
  } catch {
    return "";
  }
}
export const relayHttp = (ws) => ws.replace(/^ws/, "http");
export const relayLabel = (ws) => ws.replace(/^wss?:\/\//, "");
export const isLocalRelay = (ws) => LOCAL.test(relayLabel(ws));

export function parseInvite(text) {
  const match = String(text ?? "").trim().replace(/\s+/g, "").match(/^([A-Za-z0-9]{5})(?:@(.+))?$/);
  if (!match) return null;
  return { code: match[1].toUpperCase(), relay: match[2] ? relayWs(match[2]) : "" };
}

export async function checkRelay(ws) {
  try {
    const res = await fetch(`${relayHttp(ws)}/health`, { signal: AbortSignal.timeout(5000) });
    const body = await res.json();
    return body && body.ok && body.solo ? body : null;
  } catch {
    return null;
  }
}

const FATAL = new Set(["no_room", "taken", "full", "kicked", "replaced", "bad_request"]);

export class RoomClient {
  constructor({ relay, code, mode, name, uid, on }) {
    Object.assign(this, { relay, code, mode, name, uid, on });
    this.socket = null;
    this.closed = false;
    this.joined = false;
    this.retries = 0;
    this.rtt = null;
    this.pingAt = 0;
    this.timer = null;
  }

  connect() {
    if (this.closed) return;
    const mode = this.joined ? "join" : this.mode;
    const url = `${this.relay}/hub/room/${this.code}?mode=${mode}&v=1&uid=${this.uid}&name=${encodeURIComponent(this.name)}`;
    let socket;
    try {
      socket = new WebSocket(url);
    } catch {
      return this.fail("unreachable");
    }
    this.socket = socket;
    socket.onopen = () => {
      clearInterval(this.timer);
      this.timer = setInterval(() => this.ping(), 5000);
      this.ping();
    };
    socket.onmessage = ({ data }) => {
      if (typeof data !== "string") return;
      if (data === "pong") {
        this.rtt = Math.round(performance.now() - this.pingAt);
        return;
      }
      const cut = data.indexOf("|");
      const from = data.slice(0, cut);
      const body = data.slice(cut + 1);
      if (from !== "$") return this.on.frame(Number(from), body);
      const message = JSON.parse(body);
      if (message.t === "welcome") {
        this.joined = true;
        this.retries = 0;
      }
      if (message.t === "error" && FATAL.has(message.code)) return this.fail(message.code);
      this.on.control(message);
    };
    socket.onclose = () => {
      if (this.socket !== socket || this.closed) return;
      clearInterval(this.timer);
      if (!this.joined && this.retries >= 2) return this.fail("unreachable");
      if (this.retries >= 8) return this.fail("lost");
      this.retries += 1;
      this.on.state("reconnecting");
      setTimeout(() => this.connect(), Math.min(4000, 300 * 2 ** this.retries));
    };
    socket.onerror = () => {};
  }

  ping() {
    if (this.socket?.readyState !== 1) return;
    this.pingAt = performance.now();
    this.socket.send("ping");
  }

  fail(code) {
    if (this.closed) return;
    this.close();
    this.on.fatal(code);
  }

  send(to, payload) {
    if (this.socket?.readyState === 1) this.socket.send(`${to}|${payload}`);
  }

  control(message) {
    this.send("$", JSON.stringify(message));
  }

  get buffered() {
    return this.socket?.bufferedAmount ?? 0;
  }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    try {
      this.socket?.close(1000);
    } catch {}
  }
}
