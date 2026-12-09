// Sumo Ring. Shove everyone else off the ring. The ring shrinks, so nobody can hide.
// Each player moves themself and works out their own knock-back. The host owns the round:
// who is still in, the ring size, the scores and when the next round starts.

const W = 1280, H = 720, CX = 640, CY = 390;
const BODY = 26, RING_BIG = 300, RING_SMALL = 120, SHRINK = 40, GOAL = 5;
const ctx = Solo.canvas(W, H);

// Shared, from the host.
let state = { phase: "wait", round: 0, ring: RING_BIG, alive: [], spots: {}, scores: {}, winner: 0, champ: 0 };
// The host's own clock.
let roundTime = 0, nextAt = 0;
// Everyone's bodies, by player id. Mine is simulated here, the rest glide to what their owners send.
const bodies = {};
let frozen = 0, dashCool = 0, dashTime = 0, fallen = false;

const body = (id) => (bodies[id] ??= { x: CX, y: CY, vx: 0, vy: 0, tx: CX, ty: CY, dash: false, fall: 0 });
const me = () => body(Solo.me.id);
const inRound = (id) => state.phase === "play" && state.alive.includes(id);

// ---------------------------------------------------------------- everyone

// What this player last saw, kept apart from `state` because the host changes `state` itself before sending it.
let seen = { phase: "wait", round: 0 };

Solo.on("state", (next) => {
  const before = seen;
  seen = { phase: next.phase, round: next.round };
  state = next;
  if (next.round !== before.round && next.phase === "play") {
    for (const [id, spot] of Object.entries(next.spots)) Object.assign(body(id), { x: spot[0], y: spot[1], tx: spot[0], ty: spot[1], vx: 0, vy: 0, fall: 0, dash: false });
    frozen = 1.1;
    fallen = false;
    dashCool = 0;
    Solo.banner(`Round ${next.round}`, "Shove them off. Space to dash.", 1000);
    Solo.sfx("pick");
  }
  if (next.phase === "over" && before.phase === "play") {
    const who = Solo.player(next.winner);
    Solo.banner(next.champ ? `${Solo.player(next.champ)?.name ?? "Someone"} wins the match!` : who ? `${who.name} takes the round` : "Nobody left standing", next.champ ? "New match in a moment" : "", 1800);
    Solo.sfx(next.winner === Solo.me.id ? "win" : next.champ ? "goal" : "tick");
  }
});

Solo.on("p", (p, from) => {
  const b = body(from);
  [b.tx, b.ty, b.vx, b.vy] = p;
  b.dash = Boolean(p[4]);
});

Solo.on("fell", (id) => {
  body(id).fall = 0.001;
  Solo.sfx(id === Solo.me.id ? "lose" : "boom");
});

// ---------------------------------------------------------------- the host

function push() {
  Solo.emit("state", state);
}

function startRound() {
  const ids = Solo.players.map((p) => p.id);
  if (ids.length < 2) {
    state = { ...state, phase: "wait", alive: [], winner: 0 };
    return push();
  }
  if (state.champ) state.scores = {};
  const turn = Math.random() * Math.PI * 2;
  const spots = {};
  ids.forEach((id, i) => {
    const a = turn + (i / ids.length) * Math.PI * 2;
    spots[id] = [Math.round(CX + Math.cos(a) * 190), Math.round(CY + Math.sin(a) * 190)];
  });
  roundTime = 0;
  state = { ...state, phase: "play", round: state.round + 1, ring: RING_BIG, alive: ids, spots, winner: 0, champ: 0 };
  push();
}

function checkEnd() {
  if (state.phase !== "play" || state.alive.length > 1) return;
  const winner = state.alive[0] ?? 0;
  if (winner) state.scores[winner] = (state.scores[winner] ?? 0) + 1;
  const champ = winner && state.scores[winner] >= GOAL ? winner : 0;
  state = { ...state, phase: "over", winner, champ };
  nextAt = Date.now() + (champ ? 4500 : 2400);
  push();
}

Solo.on("out", (_, from) => {
  if (!Solo.isHost || !inRound(from)) return;
  state.alive = state.alive.filter((id) => id !== from);
  Solo.emit("fell", from);
  push();
  checkEnd();
});

Solo.onJoin((player) => {
  if (!Solo.isHost) return;
  if (state.phase === "wait") return void (Solo.players.length >= 2 && startRound());
  Solo.send("state", state, player.id);
});

Solo.onLeave((player) => {
  delete bodies[player.id];
  if (!Solo.isHost) return;
  if (Solo.players.length < 2) {
    state = { ...state, phase: "wait", alive: [] };
    return push();
  }
  if (inRound(player.id)) {
    state.alive = state.alive.filter((id) => id !== player.id);
    push();
    checkEnd();
  }
});

Solo.ready(() => {
  if (Solo.isHost) setTimeout(() => state.phase === "wait" && startRound(), 1500);
  Solo.every(5, () => {
    if (!Solo.isHost) return;
    if (state.phase === "play") {
      roundTime += 0.2;
      const ring = Math.round(RING_BIG - (RING_BIG - RING_SMALL) * Solo.clamp((roundTime - 4) / SHRINK, 0, 1));
      if (ring !== state.ring) {
        state.ring = ring;
        push();
      }
    } else if (state.phase === "over" && Date.now() >= nextAt) startRound();
  });
  Solo.every(15, () => {
    const b = me();
    if (inRound(Solo.me.id) || state.phase === "wait") Solo.send("p", [Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), dashTime > 0 ? 1 : 0]);
  });
  Solo.loop(frame);
});

// ---------------------------------------------------------------- my own body

function move(dt) {
  const b = me();
  const playing = inRound(Solo.me.id);
  if (!playing && state.phase !== "wait") return;
  frozen = Math.max(0, frozen - dt);
  dashCool = Math.max(0, dashCool - dt);
  dashTime = Math.max(0, dashTime - dt);
  const axis = frozen ? { x: 0, y: 0 } : Solo.axis();
  const len = Math.hypot(axis.x, axis.y) || 1;
  b.vx += (axis.x / len) * 1500 * dt * (Math.hypot(axis.x, axis.y) > 0.1 ? 1 : 0);
  b.vy += (axis.y / len) * 1500 * dt * (Math.hypot(axis.x, axis.y) > 0.1 ? 1 : 0);
  if (Solo.keys.Space && !dashCool && !frozen && Math.hypot(axis.x, axis.y) > 0.1) {
    b.vx += (axis.x / len) * 520;
    b.vy += (axis.y / len) * 520;
    dashCool = 1.3;
    dashTime = 0.28;
    Solo.sfx("kick");
  }
  const drag = Math.exp(-3.2 * dt);
  b.vx *= drag;
  b.vy *= drag;

  // Bumping into someone: I get pushed along the line between us, harder if they are dashing.
  for (const p of Solo.players) {
    if (p.id === Solo.me.id || (state.phase === "play" && !state.alive.includes(p.id))) continue;
    const o = body(p.id);
    const dx = b.x - o.x, dy = b.y - o.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= BODY * 2 || dist < 0.01) continue;
    const nx = dx / dist, ny = dy / dist;
    const closing = Math.max(0, (o.vx - b.vx) * nx + (o.vy - b.vy) * ny);
    const shove = closing * 0.9 + (o.dash ? 430 : 90);
    b.x += nx * (BODY * 2 - dist) * 0.5;
    b.y += ny * (BODY * 2 - dist) * 0.5;
    b.vx += nx * shove;
    b.vy += ny * shove;
    if (o.dash) Solo.sfx("hit");
  }

  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const out = Math.hypot(b.x - CX, b.y - CY) > state.ring + BODY * 0.2;
  if (state.phase === "wait") {
    if (out) Object.assign(b, { x: CX, y: CY, vx: 0, vy: 0 });
  } else if (out && !fallen) {
    fallen = true;
    Solo.toHost("out", 0);
  }
}

function frame(dt, time) {
  Solo.begin();
  move(Math.min(dt, 0.05));
  for (const p of Solo.players) {
    if (p.id === Solo.me.id) continue;
    const o = body(p.id);
    o.tx += o.vx * dt;
    o.ty += o.vy * dt;
    o.x = Solo.lerp(o.x, o.tx, Math.min(1, dt * 18));
    o.y = Solo.lerp(o.y, o.ty, Math.min(1, dt * 18));
  }

  ctx.fillStyle = "#07120b";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "middle";

  // The ring
  ctx.fillStyle = "#0f2a1a";
  ctx.beginPath();
  ctx.arc(CX, CY, state.ring, 0, 7);
  ctx.fill();
  ctx.strokeStyle = state.ring < RING_BIG ? "#ff5d5d" : "#3dff8a";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "rgba(61,255,138,.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(CX, CY, Math.max(10, state.ring * 0.45), 0, 7);
  ctx.stroke();

  // Bodies
  for (const p of Solo.players) {
    const b = body(p.id);
    const playing = state.phase === "wait" || state.alive.includes(p.id) || b.fall > 0;
    if (!playing) continue;
    if (b.fall > 0) b.fall = Math.min(1, b.fall + dt * 2.2);
    const size = BODY * (1 - b.fall);
    if (size <= 1) continue;
    ctx.globalAlpha = 1 - b.fall;
    if (b.dash || (p.id === Solo.me.id && dashTime > 0)) {
      ctx.fillStyle = "rgba(255,255,255,.25)";
      ctx.beginPath();
      ctx.arc(b.x - b.vx * 0.03, b.y - b.vy * 0.03, size + 6, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, size, 0, 7);
    ctx.fill();
    const look = Math.atan2(b.vy, b.vx);
    const moving = Math.hypot(b.vx, b.vy) > 20;
    ctx.fillStyle = "#07120b";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(b.x + (moving ? Math.cos(look) * 7 : 0) + side * 8, b.y + (moving ? Math.sin(look) * 7 : 0) - 4, size * 0.16, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = "600 13px Poppins";
    ctx.textAlign = "center";
    ctx.fillStyle = p.id === Solo.me.id ? "#fff" : "#8b978f";
    if (b.fall === 0) ctx.fillText(p.name, b.x, b.y - BODY - 14);
  }

  // Dash meter under my body
  if (inRound(Solo.me.id) && dashCool > 0) {
    const b = me();
    ctx.fillStyle = "rgba(255,255,255,.18)";
    ctx.fillRect(b.x - 22, b.y + BODY + 8, 44, 4);
    ctx.fillStyle = "#3dff8a";
    ctx.fillRect(b.x - 22, b.y + BODY + 8, 44 * (1 - dashCool / 1.3), 4);
  }

  // Scores along the top
  const list = [...Solo.players].sort((a, b) => a.id - b.id);
  const gap = Math.min(150, (W - 80) / Math.max(1, list.length));
  list.forEach((p, i) => {
    const x = W / 2 + (i - (list.length - 1) / 2) * gap;
    ctx.textAlign = "center";
    ctx.font = "600 13px Poppins";
    ctx.fillStyle = state.phase === "play" && !state.alive.includes(p.id) ? "#59645d" : p.color;
    ctx.fillText(p.name.slice(0, 12), x, 26);
    for (let k = 0; k < GOAL; k += 1) {
      ctx.fillStyle = k < (state.scores[p.id] ?? 0) ? p.color : "#12331f";
      ctx.beginPath();
      ctx.arc(x - (GOAL - 1) * 7 + k * 14, 48, 5, 0, 7);
      ctx.fill();
    }
  });

  ctx.textAlign = "center";
  ctx.font = "500 14px Poppins";
  ctx.fillStyle = "#8b978f";
  let line = `WASD or arrows to move, Space to dash. First to ${GOAL} rounds wins.`;
  if (state.phase === "wait") line = "Needs 2 players. Invite a friend to start. You can practise your dash meanwhile.";
  else if (state.phase === "play" && !state.alive.includes(Solo.me.id)) line = fallen ? "You are out. Next round in a moment." : "You join in the next round.";
  ctx.fillText(line, W / 2, H - 24);
}
