const KEEP = 200;

export class Social {
  constructor(onChange, onEvent) {
    this.onChange = onChange;
    this.onEvent = onEvent;
    this.socket = null;
    this.relay = "";
    this.available = false;
    this.connected = false;
    this.code = "";
    this.friends = new Map();
    this.requests = [];
    this.unread = {};
    this.status = "";
    this.timer = null;
    this.retry = null;
  }

  start(relay, uid, name) {
    if (this.relay === relay && this.name === name && this.socket) return;
    this.stop();
    Object.assign(this, { relay, uid, name, available: Boolean(relay) });
    if (relay) this.open();
  }

  stop() {
    clearTimeout(this.retry);
    clearInterval(this.timer);
    const socket = this.socket;
    this.socket = null;
    this.connected = false;
    try {
      socket?.close();
    } catch {}
  }

  open() {
    let socket;
    try {
      socket = new WebSocket(`${this.relay}/hub/social?v=1&uid=${this.uid}&name=${encodeURIComponent(this.name)}`);
    } catch {
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      clearInterval(this.timer);
      this.timer = setInterval(() => socket.readyState === 1 && socket.send("ping"), 25000);
    };
    socket.onmessage = ({ data }) => {
      if (data === "pong") return;
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        return;
      }
      this.handle(m);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.connected = false;
      clearInterval(this.timer);
      for (const friend of this.friends.values()) friend.online = false;
      this.onChange();
      this.retry = setTimeout(() => this.open(), 5000);
    };
    socket.onerror = () => {};
  }

  send(message) {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(message));
  }

  handle(m) {
    if (m.t === "hello") {
      this.connected = true;
      this.code = m.code;
      this.friends = new Map(m.friends.map((f) => [f.code, f]));
      this.requests = m.requests;
      for (const message of m.inbox ?? []) this.store(message.from, { from: message.from, text: message.text, at: message.at }, true);
      if (this.status) this.send({ t: "status", status: this.status });
    } else if (m.t === "presence") {
      const friend = this.friends.get(m.code);
      if (friend) {
        const cameOnline = !friend.online && m.online;
        Object.assign(friend, m);
        if (cameOnline) this.onEvent({ kind: "online", friend });
      }
    } else if (m.t === "request") {
      if (!this.requests.some((r) => r.code === m.from.code)) this.requests.push(m.from);
      this.onEvent({ kind: "request", friend: m.from });
    } else if (m.t === "friend") {
      this.friends.set(m.friend.code, m.friend);
      this.requests = this.requests.filter((r) => r.code !== m.friend.code);
      this.onEvent({ kind: "friend", friend: m.friend });
    } else if (m.t === "removed") {
      this.friends.delete(m.code);
    } else if (m.t === "sent") {
      this.onEvent({ kind: "sent", friend: m.to });
    } else if (m.t === "dm") {
      this.store(m.from, { from: m.from, text: m.text, at: m.at }, true);
      this.onEvent({ kind: "dm", friend: this.friends.get(m.from), text: m.text });
    } else if (m.t === "invite") {
      this.store(m.from, { from: m.from, invite: m.party, game: m.game, at: Date.now() }, true);
      this.onEvent({ kind: "invite", friend: this.friends.get(m.from), party: m.party, game: m.game });
    } else if (m.t === "board") {
      const waiting = this.asked?.get(m.ask);
      if (waiting) {
        this.asked.delete(m.ask);
        waiting({ board: m.board, rows: m.rows ?? [], you: m.you ?? null, with: m.with ?? 0, accounts: m.accounts ?? 0 });
      }
      return;
    } else if (m.t === "scored") {
      return;
    } else if (m.t === "error") {
      this.onEvent({ kind: "error", code: m.code });
    }
    this.onChange();
  }

  chat(code) {
    try {
      return JSON.parse(localStorage.getItem(`solo.chat.${code}`) || "[]");
    } catch {
      return [];
    }
  }

  store(code, message, incoming) {
    const log = this.chat(code);
    log.push(message);
    try {
      localStorage.setItem(`solo.chat.${code}`, JSON.stringify(log.slice(-KEEP)));
    } catch {}
    if (incoming) this.unread[code] = (this.unread[code] ?? 0) + 1;
  }

  read(code) {
    delete this.unread[code];
  }

  get unreadTotal() {
    return Object.values(this.unread).reduce((a, b) => a + b, 0) + this.requests.length;
  }

  message(code, text) {
    this.send({ t: "dm", to: code, text });
    this.store(code, { from: "me", text, at: Date.now() }, false);
    this.onChange();
  }

  invite(code, party, game) {
    this.send({ t: "invite", to: code, party, game });
    this.store(code, { from: "me", text: "Invited to your party", at: Date.now() }, false);
    this.onChange();
  }

  /** Invite a friend straight into a game that has its own window (from inside that game). */
  inviteApp(code, id, rel, name) {
    this.send({ t: "invite", to: code, party: `app:${id}:${rel}`, game: name });
    this.store(code, { from: "me", text: `Invited to your ${name} game`, at: Date.now() }, false);
    this.onChange();
  }

  /** A game's time for one of its leaderboards (the relay keeps the best). */
  score(board, value, detail) {
    this.send({ t: "score", board, value, detail });
  }

  /** A leaderboard: everyone with a time on it. Resolves to null if the relay does not answer. */
  board(board) {
    this.asked ||= new Map();
    const ask = (this.asks = (this.asks ?? 0) + 1);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.asked.delete(ask);
        resolve(null);
      }, 6000);
      this.asked.set(ask, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
      this.send({ t: "board", board, ask });
    });
  }

  setStatus(status) {
    if (status === this.status) return;
    this.status = status;
    this.send({ t: "status", status });
  }
}
