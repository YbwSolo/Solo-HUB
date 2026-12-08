const W = 1280, H = 720, R = 15, SPEED = 255, BULLET = 980, DAMAGE = 20, MAG = 12, WIN = 15;
const WALLS = [
  [300, 150, 60, 170], [920, 400, 60, 170], [560, 90, 160, 50], [560, 580, 160, 50],
  [150, 470, 170, 50], [960, 200, 170, 50], [590, 310, 100, 100], [420, 430, 50, 110], [810, 180, 50, 110],
];
const SPAWNS = [[90, 90], [1190, 630], [1190, 90], [90, 630], [640, 60], [640, 660], [70, 360], [1210, 360], [470, 250], [810, 470]];
const ctx = Solo.canvas(W, H);
const now = () => performance.now() / 1000;

const P = {};
let bullets = [], feed = [], sparks = [];
let phase = "play", nextId = 1, ammo = MAG, reloadAt = 0, fireAt = 0, dashAt = 0, dashUntil = 0, dashDir = null, hurtAt = 0, respawnAt = 0;

const get = (id) => (P[id] ||= { x: -99, y: -99, tx: -99, ty: -99, a: 0, hp: 100, alive: false, kills: 0, deaths: 0, shield: 0, flash: 0 });
const me = () => get(Solo.me.id);
const inWall = (x, y, pad = 0) => x < pad || y < pad || x > W - pad || y > H - pad || WALLS.some(([wx, wy, ww, wh]) => x > wx - pad && x < wx + ww + pad && y > wy - pad && y < wy + wh + pad);

function pickSpawn() {
  let best = SPAWNS[0], score = -1;
  for (const s of SPAWNS) {
    let nearest = 9999;
    for (const p of Solo.players) if (p.id !== Solo.me.id && get(p.id).alive) nearest = Math.min(nearest, Math.hypot(get(p.id).x - s[0], get(p.id).y - s[1]));
    nearest += Math.random() * 120;
    if (nearest > score) [best, score] = [s, nearest];
  }
  return best;
}

function spawnMe() {
  const [x, y] = pickSpawn();
  ammo = MAG;
  reloadAt = 0;
  Solo.emit("s", [x, y]);
}

Solo.on("s", ([x, y], from) => {
  Object.assign(get(from), { x, y, tx: x, ty: y, hp: 100, alive: true, shield: now() + 1.6 });
});
Solo.on("p", ([x, y, a], from) => {
  const p = get(from);
  p.tx = x;
  p.ty = y;
  p.a = a / 100;
});
Solo.on("f", ([x, y, a, id], from) => {
  const angle = a / 1000;
  bullets.push({ id: `${from}:${id}`, o: from, x, y, vx: Math.cos(angle) * BULLET, vy: Math.sin(angle) * BULLET, born: now() });
  Solo.sfx("shoot");
});
Solo.on("h", ({ b, hp }, from) => {
  const hit = bullets.find((x) => x.id === b);
  if (hit) burst(hit.x, hit.y, "#fff");
  bullets = bullets.filter((x) => x.id !== b);
  const p = get(from);
  p.hp = hp;
  p.flash = now() + 0.12;
  Solo.sfx("hit");
});
Solo.on("k", ({ by }, from) => {
  const victim = get(from);
  victim.alive = false;
  victim.deaths += 1;
  burst(victim.x, victim.y, Solo.player(from)?.color ?? "#fff", 18);
  if (by && by !== from) get(by).kills += 1;
  feed.unshift({ text: `${Solo.player(by)?.name ?? "?"}  ›  ${Solo.player(from)?.name ?? "?"}`, until: now() + 5, mine: by === Solo.me.id || from === Solo.me.id });
  feed = feed.slice(0, 5);
  if (by === Solo.me.id) Solo.sfx("pick");
  if (Solo.isHost && phase === "play" && by && get(by).kills >= WIN) {
    Solo.emit("win", by);
    setTimeout(() => Solo.emit("reset", 0), 6000);
  }
});
Solo.on("win", (id) => {
  phase = "over";
  Solo.banner(`${Solo.player(id)?.name ?? "Someone"} wins!`, "Next match in a moment", 5600);
  Solo.sfx(id === Solo.me.id ? "win" : "lose");
});
Solo.on("reset", () => {
  phase = "play";
  for (const p of Object.values(P)) p.kills = p.deaths = 0;
  bullets = [];
  spawnMe();
});
Solo.on("sync", ({ k, ph }) => {
  for (const [id, [kills, deaths]] of Object.entries(k)) Object.assign(get(id), { kills, deaths });
  phase = ph;
});

Solo.onJoin((player) => {
  if (Solo.isHost) Solo.send("sync", { k: Object.fromEntries(Object.entries(P).map(([id, p]) => [id, [p.kills, p.deaths]])), ph: phase }, player.id);
  const mine = me();
  if (mine.alive) Solo.send("s", [mine.x | 0, mine.y | 0], player.id);
});
Solo.onLeave((player) => {
  delete P[player.id];
});

function burst(x, y, color, n = 6) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * 7, v = 60 + Math.random() * 220;
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, until: now() + 0.35 + Math.random() * 0.25, color });
  }
}

addEventListener("keydown", (event) => {
  if (event.repeat) return;
  const t = now();
  if (event.code === "KeyR" && ammo < MAG && !reloadAt) reloadAt = t + 1.1;
  if (event.code === "Space" && t >= dashAt && me().alive) {
    const a = Solo.axis();
    const mine = me();
    dashDir = a.x || a.y ? a : { x: Math.cos(mine.a), y: Math.sin(mine.a) };
    dashUntil = t + 0.16;
    dashAt = t + 2;
  }
});

Solo.ready(() => {
  setTimeout(spawnMe, 400 + Math.random() * 300);
  let sent = "";
  Solo.every(18, () => {
    const p = me();
    if (!p.alive) return;
    const key = `${p.x | 0},${p.y | 0},${(p.a * 100) | 0}`;
    if (key !== sent) Solo.send("p", [p.x | 0, p.y | 0, (p.a * 100) | 0]);
    sent = key;
  });
  Solo.loop(update);
});

function update(dt) {
  const t = now();
  const mine = me();
  if (mine.alive) {
    const a = t < dashUntil ? dashDir : Solo.axis();
    const speed = (t < dashUntil ? SPEED * 3.4 : SPEED) * dt;
    const nx = mine.x + a.x * speed, ny = mine.y + a.y * speed;
    if (!inWall(nx, mine.y, R)) mine.x = nx;
    if (!inWall(mine.x, ny, R)) mine.y = ny;
    mine.a = Math.atan2(Solo.mouse.y - mine.y, Solo.mouse.x - mine.x);
    if (reloadAt && t >= reloadAt) {
      ammo = MAG;
      reloadAt = 0;
    }
    if (Solo.mouse.down && phase === "play" && t >= fireAt && !reloadAt) {
      if (ammo > 0) {
        ammo -= 1;
        fireAt = t + 0.15;
        const spread = (Math.random() - 0.5) * 0.05;
        Solo.emit("f", [(mine.x + Math.cos(mine.a) * 22) | 0, (mine.y + Math.sin(mine.a) * 22) | 0, ((mine.a + spread) * 1000) | 0, nextId++]);
      }
      if (ammo === 0) reloadAt = t + 1.1;
    }
    if (t - hurtAt > 5 && mine.hp < 100) mine.hp = Math.min(100, mine.hp + 14 * dt);
  } else if (respawnAt && t >= respawnAt && phase === "play") {
    respawnAt = 0;
    spawnMe();
  }

  for (const b of bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (inWall(b.x, b.y) || t - b.born > 1.2) {
      b.dead = true;
      burst(b.x, b.y, "#8b978f", 3);
    } else if (b.o !== Solo.me.id && mine.alive && t > mine.shield && Math.hypot(b.x - mine.x, b.y - mine.y) < R + 5) {
      b.dead = true;
      mine.hp = Math.max(0, mine.hp - DAMAGE);
      hurtAt = t;
      Solo.emit("h", { b: b.id, hp: mine.hp });
      if (mine.hp <= 0) {
        respawnAt = t + 2.2;
        Solo.emit("k", { by: b.o });
      }
    }
  }
  bullets = bullets.filter((b) => !b.dead);
  sparks = sparks.filter((s) => s.until > t);
  for (const s of sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  for (const p of Solo.players) {
    if (p.id === Solo.me.id) continue;
    const o = get(p.id);
    o.x = Solo.lerp(o.x, o.tx, Math.min(1, dt * 16));
    o.y = Solo.lerp(o.y, o.ty, Math.min(1, dt * 16));
  }
  draw(t);
}

function draw(t) {
  Solo.begin();
  ctx.fillStyle = "#060d08";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#0c1a11";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 64) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = 0; y <= H; y += 64) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();
  for (const [x, y, w, h] of WALLS) {
    ctx.fillStyle = "#121a15";
    ctx.strokeStyle = "rgba(61,255,138,.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }
  ctx.lineCap = "round";
  for (const b of bullets) {
    ctx.strokeStyle = Solo.player(b.o)?.color ?? "#ffd23d";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025);
    ctx.stroke();
  }
  for (const s of sparks) {
    ctx.fillStyle = s.color;
    ctx.globalAlpha = Math.min(1, (s.until - t) * 4);
    ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const player of Solo.players) {
    const p = get(player.id);
    if (!p.alive) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (t < p.shield) {
      ctx.strokeStyle = "rgba(255,255,255,.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, R + 7, 0, 7);
      ctx.stroke();
    }
    ctx.rotate(p.a);
    ctx.fillStyle = "#e9f5ee";
    ctx.beginPath();
    ctx.roundRect(6, -4, 22, 8, 3);
    ctx.fill();
    ctx.fillStyle = t < p.flash ? "#fff" : player.color;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#04100a";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#101812";
    ctx.fillRect(p.x - 20, p.y - 31, 40, 5);
    ctx.fillStyle = p.hp > 40 ? "#3dff8a" : "#ff5d5d";
    ctx.fillRect(p.x - 20, p.y - 31, 40 * (p.hp / 100), 5);
    ctx.fillStyle = player.id === Solo.me.id ? "#fff" : "#b9c7be";
    ctx.font = "700 11px Poppins";
    ctx.fillText(player.name.slice(0, 10), p.x, p.y - 42);
  }
  ctx.textAlign = "left";
  const board = [...Solo.players].sort((a, b) => get(b.id).kills - get(a.id).kills);
  ctx.fillStyle = "rgba(4,8,5,.72)";
  ctx.beginPath();
  ctx.roundRect(14, 14, 190, 30 + board.length * 22, 12);
  ctx.fill();
  ctx.font = "700 10px Poppins";
  ctx.fillStyle = "#59645d";
  ctx.fillText(`FIRST TO ${WIN}`, 28, 30);
  board.forEach((player, i) => {
    const y = 52 + i * 22;
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.arc(34, y, 5, 0, 7);
    ctx.fill();
    ctx.fillStyle = player.id === Solo.me.id ? "#fff" : "#b9c7be";
    ctx.font = "700 12px Poppins";
    ctx.fillText(player.name.slice(0, 11), 48, y + 1);
    ctx.textAlign = "right";
    ctx.fillText(get(player.id).kills, 190, y + 1);
    ctx.textAlign = "left";
  });
  ctx.textAlign = "right";
  feed = feed.filter((f) => f.until > t);
  feed.forEach((f, i) => {
    ctx.fillStyle = f.mine ? "#3dff8a" : "#b9c7be";
    ctx.font = "700 12px Poppins";
    ctx.fillText(f.text, W - 20, 26 + i * 20);
  });
  const mine = me();
  ctx.textAlign = "center";
  ctx.font = "700 13px Poppins";
  ctx.fillStyle = reloadAt ? "#ffd23d" : "#f2f7f3";
  ctx.fillText(reloadAt ? "RELOADING" : `${ammo} / ${MAG}`, W / 2 - 80, H - 22);
  ctx.fillStyle = t >= dashAt ? "#3dff8a" : "#59645d";
  ctx.fillText(t >= dashAt ? "DASH READY" : "DASH", W / 2 + 80, H - 22);
  if (!mine.alive && respawnAt) {
    ctx.fillStyle = "#ff8b8b";
    ctx.font = "italic 900 44px Poppins";
    ctx.fillText(`Back in ${Math.max(0, respawnAt - t).toFixed(1)}`, W / 2, H / 2);
  }
  if (Solo.players.length < 2) {
    ctx.fillStyle = "#8b978f";
    ctx.font = "500 14px Poppins";
    ctx.fillText("Nobody to shoot yet. Start a party and bring a friend.", W / 2, 30);
  }
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(Solo.mouse.x, Solo.mouse.y, 9, 0, 7);
  ctx.moveTo(Solo.mouse.x - 14, Solo.mouse.y);
  ctx.lineTo(Solo.mouse.x - 5, Solo.mouse.y);
  ctx.moveTo(Solo.mouse.x + 5, Solo.mouse.y);
  ctx.lineTo(Solo.mouse.x + 14, Solo.mouse.y);
  ctx.stroke();
}
document.body.style.cursor = "none";
