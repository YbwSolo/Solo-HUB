const W = 1280, H = 720, T = 52, COLS = 19, ROWS = 11;
const OX = (W - COLS * T) / 2, OY = 122, R = 17, FUSE = 2.3, WIN = 3;
const SPAWNS = [[1, 1], [COLS - 2, ROWS - 2], [COLS - 2, 1], [1, ROWS - 2], [9, 1], [9, ROWS - 2], [1, 5], [COLS - 2, 5]];
const ctx = Solo.canvas(W, H);
const cell = (cx, cy) => cy * COLS + cx;
const now = () => performance.now() / 1000;

let map = new Uint8Array(COLS * ROWS);
let phase = "wait", phaseAt = 0, round = 0, endTimer = null;
const bombs = new Map(), ups = new Map(), P = {}, pass = new Set();
let flames = [], lastSent = "", picking = 0;

function makeMap(seed) {
  const rand = Solo.rng(seed);
  const m = new Uint8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y += 1)
    for (let x = 0; x < COLS; x += 1) {
      const edge = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
      m[cell(x, y)] = edge || (x % 2 === 0 && y % 2 === 0) ? 1 : rand() < 0.7 ? 2 : 0;
    }
  for (const [sx, sy] of SPAWNS) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (m[cell(sx + dx, sy + dy)] === 2) m[cell(sx + dx, sy + dy)] = 0;
  return m;
}

const me = () => P[Solo.me.id];
const solid = (cx, cy) => {
  if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return true;
  const c = cell(cx, cy);
  return map[c] !== 0 || (bombs.has(c) && !pass.has(c));
};
const hits = (x, y) => [[-R, -R], [R, -R], [-R, R], [R, R]].some(([dx, dy]) => solid(Math.floor((x + dx) / T), Math.floor((y + dy) / T)));
const overlaps = (p, c) => Math.abs(p.x - ((c % COLS) * T + T / 2)) < T / 2 + R && Math.abs(p.y - (Math.floor(c / COLS) * T + T / 2)) < T / 2 + R;

function move(p, dx, dy) {
  if (dx) {
    if (!hits(p.x + dx, p.y)) p.x += dx;
    else {
      const cy = Math.floor(p.y / T) * T + T / 2;
      if (!solid(Math.floor((p.x + Math.sign(dx) * (R + 4)) / T), Math.floor(p.y / T)) && Math.abs(p.y - cy) > 0.5) p.y += Math.sign(cy - p.y) * Math.min(Math.abs(dx), Math.abs(cy - p.y));
    }
  }
  if (dy) {
    if (!hits(p.x, p.y + dy)) p.y += dy;
    else {
      const cx = Math.floor(p.x / T) * T + T / 2;
      if (!solid(Math.floor(p.x / T), Math.floor((p.y + Math.sign(dy) * (R + 4)) / T)) && Math.abs(p.x - cx) > 0.5) p.x += Math.sign(cx - p.x) * Math.min(Math.abs(dy), Math.abs(cx - p.x));
    }
  }
}

function ensure(id) {
  P[id] ||= { x: 0, y: 0, tx: 0, ty: 0, alive: false, max: 1, range: 2, speed: 0, wins: 0 };
  return P[id];
}

Solo.on("p", ([x, y], from) => {
  const p = ensure(from);
  p.tx = x;
  p.ty = y;
});

Solo.on("bomb", (c, from) => {
  if (!Solo.isHost) return;
  const p = P[from];
  if (phase !== "play" || !p?.alive || bombs.has(c) || map[c] !== 0) return;
  if ([...bombs.values()].filter((b) => b.o === from).length >= p.max) return;
  Solo.emit("placed", { c, o: from, r: p.range });
});

Solo.on("placed", ({ c, o, r }) => {
  bombs.set(c, { o, r, at: now() + FUSE });
  const mine = me();
  if (mine && overlaps(mine, c)) pass.add(c);
  Solo.sfx("click");
});

function explode(first) {
  const queue = [first], gone = [], fire = new Set(), broken = [];
  while (queue.length) {
    const c = queue.shift();
    const bomb = bombs.get(c);
    if (!bomb || gone.includes(c)) continue;
    gone.push(c);
    fire.add(c);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let i = 1; i <= bomb.r; i += 1) {
        const x = (c % COLS) + dx * i, y = Math.floor(c / COLS) + dy * i, n = cell(x, y);
        if (map[n] === 1) break;
        fire.add(n);
        if (map[n] === 2) {
          if (!broken.some((b) => b[0] === n)) {
            const roll = Math.random();
            broken.push([n, roll < 0.12 ? 1 : roll < 0.24 ? 2 : roll < 0.33 ? 3 : 0]);
          }
          break;
        }
        if (bombs.has(n)) queue.push(n);
      }
    }
  }
  Solo.emit("boom", { b: gone, f: [...fire], k: broken });
}

Solo.on("boom", ({ b, f, k }) => {
  for (const c of b) {
    bombs.delete(c);
    pass.delete(c);
  }
  for (const c of f) ups.delete(c);
  for (const [c, kind] of k) {
    map[c] = 0;
    if (kind) ups.set(c, kind);
  }
  const until = now() + 0.5;
  for (const c of f) flames.push({ c, until });
  Solo.sfx("boom");
});

Solo.on("dead", (_, from) => {
  if (P[from]) P[from].alive = false;
  Solo.sfx("hit");
  if (Solo.isHost) checkEnd();
});

Solo.on("pick", (c, from) => {
  if (Solo.isHost && ups.has(c) && P[from]?.alive) Solo.emit("got", { c, id: from, k: ups.get(c) });
});

Solo.on("got", ({ c, id, k }) => {
  ups.delete(c);
  const p = P[id];
  if (!p) return;
  if (k === 1) p.max = Math.min(6, p.max + 1);
  if (k === 2) p.range = Math.min(8, p.range + 1);
  if (k === 3) p.speed = Math.min(4, p.speed + 1);
  if (id === Solo.me.id) Solo.sfx("pick");
});

Solo.on("round", ({ seed, n, spawn, wins }) => {
  map = makeMap(seed);
  round = n;
  bombs.clear();
  ups.clear();
  pass.clear();
  flames = [];
  for (const id of Object.keys(P)) P[id].alive = false;
  for (const [id, index] of Object.entries(spawn)) {
    const p = ensure(id);
    const [sx, sy] = SPAWNS[index % SPAWNS.length];
    Object.assign(p, { x: sx * T + T / 2, y: sy * T + T / 2, alive: true, max: 1, range: 2, speed: 0, wins: wins[id] ?? 0 });
    p.tx = p.x;
    p.ty = p.y;
  }
  phase = "count";
  phaseAt = now() + 3;
  Solo.banner(`Round ${n}`, "Get ready", 1400);
});

Solo.on("end", ({ w, wins }) => {
  phase = "over";
  for (const [id, n] of Object.entries(wins)) if (P[id]) P[id].wins = n;
  const winner = Solo.player(Number(w));
  Solo.banner(winner ? `${winner.name} wins the round` : "Nobody survived", "", 2600);
  Solo.sfx(Number(w) === Solo.me.id ? "win" : "lose");
});

Solo.on("match", ({ w }) => {
  const winner = Solo.player(Number(w));
  Solo.banner(`${winner ? winner.name : "Someone"} wins the match!`, "New match in a moment", 4600);
  Solo.sfx("win");
});

Solo.on("sync", (s) => {
  map = Uint8Array.from(s.map);
  round = s.n;
  phase = s.phase === "wait" ? "wait" : "play";
  bombs.clear();
  ups.clear();
  for (const [c, o, r, left] of s.bombs) bombs.set(c, { o, r, at: now() + left });
  for (const [c, k] of s.ups) ups.set(c, k);
  for (const [id, p] of Object.entries(s.P)) Object.assign(ensure(id), p, { tx: p.x, ty: p.y });
  ensure(Solo.me.id).alive = false;
  Solo.banner("Round in progress", "You are in the next one", 2600);
});

function newRound() {
  clearTimeout(endTimer);
  endTimer = null;
  const spawn = {}, wins = {};
  const order = Solo.players.map((p) => p.id).sort(() => Math.random() - 0.5);
  order.forEach((id, i) => {
    spawn[id] = i;
    wins[id] = P[id]?.wins ?? 0;
  });
  Solo.emit("round", { seed: (Math.random() * 2 ** 31) | 0, n: round + 1, spawn, wins });
}

function checkEnd() {
  if (phase !== "play" || endTimer) return;
  const ids = Solo.players.map((p) => p.id).filter((id) => P[id]);
  const alive = ids.filter((id) => P[id].alive);
  if (alive.length > (ids.length > 1 ? 1 : 0)) return;
  endTimer = setTimeout(() => {
    const still = Solo.players.map((p) => p.id).filter((id) => P[id]?.alive);
    const w = still.length === 1 && Solo.players.length > 1 ? still[0] : 0;
    if (w) P[w].wins += 1;
    const wins = Object.fromEntries(Object.entries(P).map(([id, p]) => [id, p.wins]));
    Solo.emit("end", { w, wins });
    const champion = w && P[w].wins >= WIN;
    setTimeout(() => {
      if (!champion) return newRound();
      Solo.emit("match", { w });
      for (const p of Object.values(P)) p.wins = 0;
      round = 0;
      setTimeout(newRound, 4800);
    }, 2800);
  }, 900);
}

Solo.onJoin((player) => {
  if (!Solo.isHost || phase === "wait") return;
  ensure(player.id);
  const t = now();
  Solo.send("sync", {
    map: Array.from(map), n: round, phase,
    bombs: [...bombs].map(([c, b]) => [c, b.o, b.r, Math.max(0, b.at - t)]),
    ups: [...ups],
    P: Object.fromEntries(Object.entries(P).map(([id, p]) => [id, { x: p.x, y: p.y, alive: p.alive, max: p.max, range: p.range, speed: p.speed, wins: p.wins }])),
  }, player.id);
});

Solo.onLeave((player) => {
  delete P[player.id];
  if (Solo.isHost) checkEnd();
});

addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.repeat) return;
  const p = me();
  if (phase === "play" && p?.alive) Solo.toHost("bomb", cell(Math.floor(p.x / T), Math.floor(p.y / T)));
});

Solo.ready(() => {
  ensure(Solo.me.id);
  if (Solo.isHost) setTimeout(() => phase === "wait" && newRound(), 1500);
  Solo.every(15, () => {
    const p = me();
    if (!p?.alive) return;
    const key = `${p.x | 0},${p.y | 0}`;
    if (key === lastSent) return;
    lastSent = key;
    Solo.send("p", [p.x | 0, p.y | 0]);
  });
  Solo.every(30, () => {
    if (!Solo.isHost || phase !== "play") return;
    const t = now();
    for (const [c, b] of bombs) if (b.at <= t) return explode(c);
  });
  Solo.loop(update);
});

function update(dt) {
  const t = now();
  if (phase === "count" && t >= phaseAt) {
    phase = "play";
    Solo.banner("Go!", "", 600);
  }
  flames = flames.filter((f) => f.until > t);
  const mine = me();
  if (mine?.alive && phase === "play") {
    const a = Solo.axis();
    const speed = (178 + mine.speed * 26) * dt;
    move(mine, a.x * speed, 0);
    move(mine, 0, a.y * speed);
    for (const c of [...pass]) if (!bombs.has(c) || !overlaps(mine, c)) pass.delete(c);
    const c = cell(Math.floor(mine.x / T), Math.floor(mine.y / T));
    if (flames.some((f) => f.c === c)) {
      mine.alive = false;
      Solo.emit("dead", 0);
    } else if (ups.has(c) && t > picking) {
      picking = t + 0.3;
      Solo.toHost("pick", c);
    }
  }
  for (const [id, p] of Object.entries(P)) {
    if (Number(id) === Solo.me.id) continue;
    p.x = Solo.lerp(p.x, p.tx, Math.min(1, dt * 18));
    p.y = Solo.lerp(p.y, p.ty, Math.min(1, dt * 18));
  }
  draw(t);
}

function box(x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function draw(t) {
  Solo.begin();
  ctx.fillStyle = "#040604";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "middle";
  const list = Solo.players;
  const slot = Math.min(190, (W - 80) / Math.max(1, list.length));
  list.forEach((player, i) => {
    const p = P[player.id];
    const x = W / 2 - (slot * list.length) / 2 + i * slot;
    box(x + 6, 28, slot - 12, 62, 14, "#0a100c", p?.alive ? player.color : "#1b241e");
    ctx.globalAlpha = p?.alive || phase !== "play" ? 1 : 0.4;
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.arc(x + 32, 59, 11, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#f2f7f3";
    ctx.font = "700 14px Poppins";
    ctx.textAlign = "left";
    ctx.fillText(player.name.slice(0, 11), x + 52, 50);
    for (let w = 0; w < WIN; w += 1) {
      ctx.fillStyle = w < (p?.wins ?? 0) ? "#3dff8a" : "#1e2a22";
      ctx.beginPath();
      ctx.arc(x + 58 + w * 16, 72, 5, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });

  ctx.save();
  ctx.translate(OX, OY);
  for (let y = 0; y < ROWS; y += 1)
    for (let x = 0; x < COLS; x += 1) {
      const v = map[cell(x, y)], px = x * T, py = y * T;
      ctx.fillStyle = (x + y) % 2 ? "#08120b" : "#0a160e";
      ctx.fillRect(px, py, T, T);
      if (v === 1) {
        box(px + 1, py + 1, T - 2, T - 2, 8, "#17211b", null);
        box(px + 5, py + 5, T - 10, T - 14, 6, "#222f27", null);
      } else if (v === 2) {
        ctx.lineWidth = 2;
        box(px + 3, py + 3, T - 6, T - 6, 8, "#14703b", "#3dff8a55");
        ctx.strokeStyle = "#0c4a27";
        ctx.beginPath();
        ctx.moveTo(px + 10, py + 10);
        ctx.lineTo(px + T - 10, py + T - 10);
        ctx.moveTo(px + T - 10, py + 10);
        ctx.lineTo(px + 10, py + T - 10);
        ctx.stroke();
      }
    }
  ctx.textAlign = "center";
  for (const [c, k] of ups) {
    const px = (c % COLS) * T + T / 2, py = Math.floor(c / COLS) * T + T / 2 + Math.sin(t * 4 + c) * 2;
    ctx.fillStyle = ["", "#ffd23d", "#ff8a3d", "#3ad6ff"][k];
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#04100a";
    ctx.font = "700 13px Poppins";
    ctx.fillText(["", "+B", "+R", "+S"][k], px, py + 1);
  }
  for (const [c, b] of bombs) {
    const px = (c % COLS) * T + T / 2, py = Math.floor(c / COLS) * T + T / 2;
    const left = Math.max(0, b.at - t), pulse = 1 + Math.sin((FUSE - left) * (6 + (FUSE - left) * 5)) * 0.08;
    ctx.fillStyle = "#050806";
    ctx.strokeStyle = left < 0.6 ? "#ffd23d" : Solo.player(b.o)?.color ?? "#3dff8a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py + 2, 17 * pulse, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(px - 6, py - 5, 3.5, 0, 7);
    ctx.fill();
  }
  for (const f of flames) {
    const px = (f.c % COLS) * T, py = Math.floor(f.c / COLS) * T, a = Math.min(1, (f.until - t) * 3);
    ctx.globalAlpha = a;
    box(px + 2, py + 2, T - 4, T - 4, 12, "#b6ff5c", null);
    box(px + 11, py + 11, T - 22, T - 22, 8, "#fffbd0", null);
    ctx.globalAlpha = 1;
  }
  for (const player of list) {
    const p = P[player.id];
    if (!p?.alive) continue;
    ctx.fillStyle = "rgba(0,0,0,.4)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 15, 15, 5, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, R + 1, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#04100a";
    ctx.beginPath();
    ctx.arc(p.x - 6, p.y - 3, 3.5, 0, 7);
    ctx.arc(p.x + 6, p.y - 3, 3.5, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#f2f7f3";
    ctx.font = "700 11px Poppins";
    ctx.fillText(player.name.slice(0, 10), p.x, p.y - 28);
  }
  ctx.restore();
  ctx.textAlign = "center";
  if (phase === "count") {
    ctx.fillStyle = "#3dff8a";
    ctx.font = "italic 900 120px Poppins";
    ctx.fillText(Math.max(1, Math.ceil(phaseAt - t)), W / 2, H / 2 + 60);
  }
  if (phase === "wait") {
    ctx.fillStyle = "#8b978f";
    ctx.font = "500 18px Poppins";
    ctx.fillText("Starting…", W / 2, H / 2);
  }
  const mine = me();
  ctx.fillStyle = "#59645d";
  ctx.font = "500 12px Poppins";
  ctx.fillText(mine ? `Bombs ${mine.max}   Range ${mine.range}   Speed ${mine.speed + 1}      WASD move · Space bomb` : "", W / 2, H - 14);
}
