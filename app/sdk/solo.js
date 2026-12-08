(() => {
  const post = (message) => parent.postMessage({ solo: 1, ...message }, "*");
  const handlers = new Map();
  const fns = { ready: [], join: [], leave: [], host: [] };
  let roster = [];
  const active = new Set();
  let started = false;

  const css = document.createElement("style");
  css.textContent = `@font-face{font-family:Poppins;font-weight:500;src:url(/__solo/fonts/poppins-latin-500-normal.woff2) format("woff2")}
@font-face{font-family:Poppins;font-weight:700;src:url(/__solo/fonts/poppins-latin-700-normal.woff2) format("woff2")}
@font-face{font-family:Poppins;font-weight:900;font-style:italic;src:url(/__solo/fonts/poppins-latin-900-italic.woff2) format("woff2")}
html,body{margin:0;height:100%;overflow:hidden;background:#040604;color:#f2f7f3;font-family:Poppins,system-ui,sans-serif;user-select:none;-webkit-font-smoothing:antialiased}
body{display:grid;place-items:center}
canvas.solo{display:block;outline:0}
#solo-banner{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;z-index:50;opacity:0;transition:opacity .25s}
#solo-banner.on{opacity:1}
#solo-banner{width:92vw}
#solo-banner b{display:block;font:italic 900 clamp(20px,5.2vw,58px) Poppins;letter-spacing:-1px;text-shadow:0 0 30px rgba(61,255,138,.7),0 4px 0 rgba(0,0,0,.5)}
#solo-banner span{display:block;font:500 clamp(11px,1.5vw,16px) Poppins;color:#b9c7be;margin-top:4px;text-shadow:0 2px 0 rgba(0,0,0,.6)}`;
  document.head.append(css);

  const Solo = {
    me: null,
    players: [],
    isHost: false,
    hostId: 0,
    offline: false,
    game: null,
    keys: {},
    mouse: { x: 0, y: 0, down: false },
    view: { w: 0, h: 0, scale: 1, canvas: null, ctx: null },

    ready(fn) {
      if (started) fn(Solo);
      else fns.ready.push(fn);
    },
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(fn);
    },
    onJoin: (fn) => fns.join.push(fn),
    onLeave: (fn) => fns.leave.push(fn),
    onHost: (fn) => fns.host.push(fn),
    send(type, data, to) {
      post({ t: "send", to: to === undefined ? "*" : to === "host" ? "h" : String(to), d: JSON.stringify([type, data]) });
    },
    emit(type, data) {
      Solo.send(type, data);
      dispatch(type, data, Solo.me.id);
    },
    toHost(type, data) {
      if (Solo.isHost) dispatch(type, data, Solo.me.id);
      else Solo.send(type, data, "host");
    },
    player: (id) => Solo.players.find((p) => p.id === id) ?? null,
    exit: () => post({ t: "exit" }),

    canvas(w, h) {
      const canvas = document.createElement("canvas");
      canvas.className = "solo";
      canvas.tabIndex = 0;
      document.body.append(canvas);
      const ctx = canvas.getContext("2d");
      const view = Solo.view;
      Object.assign(view, { w, h, canvas, ctx });
      const fit = () => {
        const dpr = window.devicePixelRatio || 1;
        const scale = Math.min(innerWidth / w, innerHeight / h);
        view.scale = scale;
        canvas.style.width = `${Math.floor(w * scale)}px`;
        canvas.style.height = `${Math.floor(h * scale)}px`;
        canvas.width = Math.floor(w * scale * dpr);
        canvas.height = Math.floor(h * scale * dpr);
        view.base = [scale * dpr, 0, 0, scale * dpr, 0, 0];
        ctx.setTransform(...view.base);
      };
      addEventListener("resize", fit);
      fit();
      canvas.focus();
      return ctx;
    },
    begin() {
      const { ctx, w, h, base } = Solo.view;
      ctx.setTransform(...base);
      ctx.clearRect(0, 0, w, h);
      return ctx;
    },
    axis() {
      const k = Solo.keys;
      let x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      let y = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
      const pad = navigator.getGamepads?.()[0];
      if (pad && !x && !y) {
        if (Math.abs(pad.axes[0]) > 0.25) x = pad.axes[0];
        if (Math.abs(pad.axes[1]) > 0.25) y = pad.axes[1];
      }
      const length = Math.hypot(x, y);
      return length > 1 ? { x: x / length, y: y / length } : { x, y };
    },
    loop(fn) {
      let last = performance.now();
      const frame = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        fn(dt, now / 1000);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    },
    every: (hz, fn) => setInterval(fn, 1000 / hz),
    rng(seed) {
      let a = seed >>> 0 || 1;
      return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    lerp: (a, b, t) => a + (b - a) * t,
    clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    banner(text, sub = "", ms = 1800) {
      let el = document.getElementById("solo-banner");
      if (!el) {
        el = document.createElement("div");
        el.id = "solo-banner";
        document.body.append(el);
      }
      el.innerHTML = "<b></b><span></span>";
      el.firstChild.textContent = text;
      el.lastChild.textContent = sub;
      el.classList.add("on");
      clearTimeout(el.timer);
      if (ms) el.timer = setTimeout(() => el.classList.remove("on"), ms);
    },
    sfx(kind) {
      try {
        audio ||= new AudioContext();
        const [freq, to, dur, type, vol] = SOUNDS[kind] ?? SOUNDS.click;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audio.currentTime);
        osc.frequency.exponentialRampToValueAtTime(to, audio.currentTime + dur);
        gain.gain.setValueAtTime(vol, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
        osc.connect(gain).connect(audio.destination);
        osc.start();
        osc.stop(audio.currentTime + dur);
      } catch {}
    },
  };
  let audio = null;
  const SOUNDS = {
    click: [520, 700, 0.06, "square", 0.05],
    shoot: [620, 140, 0.09, "square", 0.05],
    hit: [200, 70, 0.14, "sawtooth", 0.08],
    boom: [130, 32, 0.38, "sawtooth", 0.14],
    pick: [520, 1040, 0.13, "triangle", 0.09],
    kick: [240, 110, 0.1, "triangle", 0.12],
    goal: [392, 784, 0.5, "triangle", 0.12],
    win: [523, 1046, 0.7, "triangle", 0.12],
    lose: [300, 90, 0.5, "sawtooth", 0.08],
    tick: [880, 880, 0.05, "square", 0.04],
  };

  function dispatch(type, data, from) {
    for (const fn of handlers.get(type) ?? []) fn(data, from);
  }

  function rebuild() {
    const before = Solo.players;
    Solo.players = roster.filter((p) => active.has(p.id)).map((p) => ({ ...p, isHost: p.id === Solo.hostId, isMe: p.id === Solo.me.id }));
    Solo.me = Solo.players.find((p) => p.isMe) ?? Solo.me;
    const wasHost = Solo.isHost;
    Solo.isHost = Solo.me.id === Solo.hostId;
    if (!started) return;
    for (const p of Solo.players) if (!before.some((b) => b.id === p.id)) for (const fn of fns.join) fn(p);
    for (const b of before) if (!Solo.players.some((p) => p.id === b.id)) for (const fn of fns.leave) fn(b);
    if (wasHost !== Solo.isHost) for (const fn of fns.host) fn(Solo.isHost);
  }

  addEventListener("message", (event) => {
    const m = event.data;
    if (event.source !== parent || !m || m.solo !== 1) return;
    if (m.t === "init" || m.t === "players") {
      roster = m.players;
      Solo.hostId = m.host;
      if (m.t === "init") {
        Solo.game = m.game;
        Solo.offline = m.offline;
        Solo.me = { ...roster.find((p) => p.id === m.me), isMe: true };
        active.add(m.me);
      }
      for (const id of [...active]) if (!roster.some((p) => p.id === id)) active.delete(id);
      rebuild();
      if (m.t === "init") {
        started = true;
        Solo.send("$hello", { first: true });
        for (const fn of fns.ready.splice(0)) fn(Solo);
      }
    } else if (m.t === "msg" && started) {
      let type, data;
      try {
        [type, data] = JSON.parse(m.d);
      } catch {
        return;
      }
      if (type === "$hello") {
        if (data?.first) Solo.send("$hello", { first: false }, m.from);
        if (!active.has(m.from)) {
          active.add(m.from);
          rebuild();
        }
        return;
      }
      dispatch(type, data, m.from);
    }
  });

  const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"]);
  addEventListener("keydown", (event) => {
    const typing = /^(INPUT|TEXTAREA)$/.test(event.target.tagName);
    if (event.code === "Escape") {
      event.preventDefault();
      return post({ t: "menu" });
    }
    if (typing) return;
    Solo.keys[event.code] = true;
    if (GAME_KEYS.has(event.code)) event.preventDefault();
  });
  addEventListener("keyup", (event) => {
    Solo.keys[event.code] = false;
  });
  addEventListener("blur", () => {
    for (const key of Object.keys(Solo.keys)) Solo.keys[key] = false;
    Solo.mouse.down = false;
  });
  const track = (event) => {
    const canvas = Solo.view.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    Solo.mouse.x = ((event.clientX - rect.left) / rect.width) * Solo.view.w;
    Solo.mouse.y = ((event.clientY - rect.top) / rect.height) * Solo.view.h;
  };
  addEventListener("mousemove", track);
  addEventListener("mousedown", (event) => {
    track(event);
    if (event.button === 0) Solo.mouse.down = true;
  });
  addEventListener("mouseup", (event) => {
    if (event.button === 0) Solo.mouse.down = false;
  });
  addEventListener("contextmenu", (event) => event.preventDefault());

  window.Solo = Solo;
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => post({ t: "ready" }));
  else post({ t: "ready" });
})();
