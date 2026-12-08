const W = 1280, H = 720, L = 70, Rt = 1210, Tp = 96, B = 680, GOAL = 210, CAR = 22, BALL = 17, WIN = 5;
const MY = (Tp + B) / 2;
const TEAM = ["#3dff8a", "#3ad6ff"];
const ctx = Solo.canvas(W, H);
const now = () => performance.now() / 1000;

const cars = {};
const ball = { x: W / 2, y: MY, vx: 0, vy: 0 };
let teams = {}, score = [0, 0], phase = "wait", phaseAt = 0, boost = 1, ignoreUntil = 0, lastKick = 0, trail = [];

const car = (id) => (cars[id] ||= { x: W / 2, y: MY, a: 0, vx: 0, vy: 0, tx: W / 2, ty: MY, ta: 0, boosting: false });
const me = () => car(Solo.me.id);
const teamOf = (id) => teams[id] ?? 0;

function spawn(id) {
  const side = teamOf(id);
  const mates = Solo.players.filter((p) => teamOf(p.id) === side).map((p) => p.id);
  const i = mates.indexOf(id), n = mates.length;
  const c = car(id);
  c.x = side === 0 ? L + 190 + (i % 2) * 110 : Rt - 190 - (i % 2) * 110;
  c.y = MY + (i - (n - 1) / 2) * 110;
  c.a = side === 0 ? 0 : Math.PI;
  c.vx = c.vy = 0;
  Object.assign(c, { tx: c.x, ty: c.y, ta: c.a });
}

Solo.on("teams", (t) => {
  teams = t;
});
Solo.on("c", ([x, y, a, boosting], from) => {
  const c = car(from);
  c.tx = x;
  c.ty = y;
  c.ta = a / 100;
  c.boosting = Boolean(boosting);
});
Solo.on("kick", (b, from) => {
  if (!Solo.isHost || phase !== "play") return;
  Object.assign(ball, b);
  lastKick = from;
  Solo.send("b", [ball.x | 0, ball.y | 0, ball.vx | 0, ball.vy | 0, from]);
});
Solo.on("b", ([x, y, vx, vy, by]) => {
  if (now() < ignoreUntil && by !== Solo.me.id) return;
  const far = Math.hypot(x - ball.x, y - ball.y) > 140 || by;
  ball.x = far ? x : Solo.lerp(ball.x, x, 0.35);
  ball.y = far ? y : Solo.lerp(ball.y, y, 0.35);
  ball.vx = vx;
  ball.vy = vy;
  if (by && by !== Solo.me.id) Solo.sfx("kick");
});
Solo.on("kickoff", ({ s, t }) => {
  score = s;
  teams = t;
  Object.assign(ball, { x: W / 2, y: MY, vx: 0, vy: 0 });
  for (const p of Solo.players) spawn(p.id);
  phase = "count";
  phaseAt = now() + 3;
  boost = 1;
});
Solo.on("goal", ({ team, by, s }) => {
  score = s;
  phase = "goal";
  const scorer = Solo.player(by);
  Solo.banner("GOAL!", scorer ? `${scorer.name} scores for ${team ? "Blue" : "Green"}` : `${team ? "Blue" : "Green"} score`, 2200);
  Solo.sfx("goal");
});
Solo.on("final", ({ team }) => {
  phase = "final";
  Solo.banner(`${team ? "Blue" : "Green"} win!`, "New match in a moment", 5200);
  Solo.sfx(teamOf(Solo.me.id) === team ? "win" : "lose");
});
Solo.on("sync", ({ s, t, b, ph }) => {
  score = s;
  teams = t;
  Object.assign(ball, b);
  phase = ph === "wait" ? "wait" : "play";
  spawn(Solo.me.id);
});

function assignTeams() {
  const t = {};
  const counts = [0, 0];
  for (const p of Solo.players) {
    if (teams[p.id] !== undefined) {
      t[p.id] = teams[p.id];
      counts[t[p.id]] += 1;
    }
  }
  for (const p of Solo.players) {
    if (t[p.id] !== undefined) continue;
    t[p.id] = counts[0] <= counts[1] ? 0 : 1;
    counts[t[p.id]] += 1;
  }
  return t;
}

function kickoff(reset) {
  if (reset) {
    score = [0, 0];
    teams = {};
    const shuffled = Solo.players.map((p) => p.id).sort(() => Math.random() - 0.5);
    shuffled.forEach((id, i) => (teams[id] = i % 2));
  }
  Solo.emit("kickoff", { s: score, t: assignTeams() });
}

Solo.onJoin((player) => {
  if (!Solo.isHost || phase === "wait") return;
  teams = assignTeams();
  Solo.send("teams", teams);
  Solo.send("sync", { s: score, t: teams, b: { ...ball }, ph: phase }, player.id);
});
Solo.onLeave((player) => {
  delete cars[player.id];
});

function stepBall(dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.exp(-0.55 * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  const inMouth = Math.abs(ball.y - MY) < GOAL / 2 - BALL;
  if (ball.y < Tp + BALL) {
    ball.y = Tp + BALL;
    ball.vy = Math.abs(ball.vy) * 0.82;
  }
  if (ball.y > B - BALL) {
    ball.y = B - BALL;
    ball.vy = -Math.abs(ball.vy) * 0.82;
  }
  if (!inMouth) {
    if (ball.x < L + BALL) {
      ball.x = L + BALL;
      ball.vx = Math.abs(ball.vx) * 0.82;
    }
    if (ball.x > Rt - BALL) {
      ball.x = Rt - BALL;
      ball.vx = -Math.abs(ball.vx) * 0.82;
    }
  }
}

function drive(dt) {
  const c = me();
  const k = Solo.keys;
  const a = Solo.axis();
  const throttle = -a.y, steer = a.x;
  const wants = (k.ShiftLeft || k.ShiftRight || k.Space) && boost > 0.02 && throttle > 0;
  c.boosting = Boolean(wants);
  boost = Solo.clamp(boost + (wants ? -dt / 2.2 : dt / 7), 0, 1);
  const fx = Math.cos(c.a), fy = Math.sin(c.a);
  let forward = c.vx * fx + c.vy * fy;
  let side = -c.vx * fy + c.vy * fx;
  forward += throttle * (wants ? 1150 : 640) * dt;
  forward *= Math.exp(-(throttle ? 1.1 : 2.2) * dt);
  side *= Math.exp(-6 * dt);
  const top = wants ? 640 : 430;
  forward = Solo.clamp(forward, -260, top);
  c.a += steer * 3.5 * dt * Solo.clamp(forward / 160, -1, 1);
  const nx = Math.cos(c.a), ny = Math.sin(c.a);
  c.vx = nx * forward - ny * side;
  c.vy = ny * forward + nx * side;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  if (c.x < L + CAR || c.x > Rt - CAR) {
    c.x = Solo.clamp(c.x, L + CAR, Rt - CAR);
    c.vx *= -0.3;
  }
  if (c.y < Tp + CAR || c.y > B - CAR) {
    c.y = Solo.clamp(c.y, Tp + CAR, B - CAR);
    c.vy *= -0.3;
  }
  for (const p of Solo.players) {
    if (p.id === Solo.me.id) continue;
    const o = car(p.id);
    const dx = c.x - o.x, dy = c.y - o.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < CAR * 2) {
      c.x += (dx / d) * (CAR * 2 - d) * 0.6;
      c.y += (dy / d) * (CAR * 2 - d) * 0.6;
      c.vx += (dx / d) * 60;
      c.vy += (dy / d) * 60;
    }
  }
  const dx = ball.x - c.x, dy = ball.y - c.y, d = Math.hypot(dx, dy);
  if (d > 0 && d < CAR + BALL) {
    const ux = dx / d, uy = dy / d;
    const rel = (c.vx - ball.vx) * ux + (c.vy - ball.vy) * uy;
    ball.x = c.x + ux * (CAR + BALL + 1);
    ball.y = c.y + uy * (CAR + BALL + 1);
    if (rel > 0) {
      const power = rel * 1.35 + 90;
      ball.vx += ux * power;
      ball.vy += uy * power;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 1250) {
        ball.vx *= 1250 / speed;
        ball.vy *= 1250 / speed;
      }
      c.vx -= ux * rel * 0.25;
      c.vy -= uy * rel * 0.25;
      ignoreUntil = now() + 0.14;
      Solo.sfx("kick");
      Solo.toHost("kick", { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy });
    }
  }
}

Solo.ready(() => {
  car(Solo.me.id);
  if (Solo.isHost) setTimeout(() => phase === "wait" && kickoff(true), 1500);
  let sent = "";
  Solo.every(18, () => {
    const c = me();
    const key = `${c.x | 0},${c.y | 0},${(c.a * 100) | 0},${c.boosting ? 1 : 0}`;
    if (key !== sent) Solo.send("c", [c.x | 0, c.y | 0, (c.a * 100) | 0, c.boosting ? 1 : 0]);
    sent = key;
  });
  let sentBall = "";
  Solo.every(12, () => {
    if (!Solo.isHost || phase !== "play") return;
    const key = `${ball.x | 0},${ball.y | 0}`;
    if (key !== sentBall) Solo.send("b", [ball.x | 0, ball.y | 0, ball.vx | 0, ball.vy | 0, 0]);
    sentBall = key;
  });
  Solo.loop(update);
});

function update(dt) {
  const t = now();
  if (phase === "count" && t >= phaseAt) {
    phase = "play";
    Solo.banner("Go!", "", 500);
  }
  if (phase === "play") {
    drive(dt);
    stepBall(dt);
    if (Solo.isHost && Math.abs(ball.y - MY) < GOAL / 2 && (ball.x < L - BALL || ball.x > Rt + BALL)) {
      const team = ball.x < L ? 1 : 0;
      score = [...score];
      score[team] += 1;
      Solo.emit("goal", { team, by: teamOf(lastKick) === team ? lastKick : 0, s: score });
      lastKick = 0;
      const done = score[team] >= WIN;
      setTimeout(() => {
        if (!done) return kickoff(false);
        Solo.emit("final", { team });
        setTimeout(() => kickoff(true), 5400);
      }, 2400);
    }
  } else if (phase === "goal" || phase === "final") {
    stepBall(dt);
  }
  for (const p of Solo.players) {
    if (p.id === Solo.me.id) continue;
    const c = car(p.id);
    c.x = Solo.lerp(c.x, c.tx, Math.min(1, dt * 16));
    c.y = Solo.lerp(c.y, c.ty, Math.min(1, dt * 16));
    let da = c.ta - c.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    c.a += da * Math.min(1, dt * 16);
  }
  trail.push([ball.x, ball.y]);
  if (trail.length > 14) trail.shift();
  draw(t);
}

function draw() {
  Solo.begin();
  ctx.fillStyle = "#040604";
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 10; i += 1) {
    ctx.fillStyle = i % 2 ? "#0a1a10" : "#0c1f13";
    ctx.fillRect(L + ((Rt - L) / 10) * i, Tp, (Rt - L) / 10 + 1, B - Tp);
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(61,255,138,.35)";
  ctx.strokeRect(L, Tp, Rt - L, B - Tp);
  ctx.beginPath();
  ctx.moveTo(W / 2, Tp);
  ctx.lineTo(W / 2, B);
  ctx.moveTo(W / 2 + 84, MY);
  ctx.arc(W / 2, MY, 84, 0, 7);
  ctx.stroke();
  for (const side of [0, 1]) {
    const x = side ? Rt : L - 34;
    ctx.fillStyle = side ? "rgba(58,214,255,.16)" : "rgba(61,255,138,.16)";
    ctx.fillRect(x, MY - GOAL / 2, 34, GOAL);
    ctx.strokeStyle = TEAM[side];
    ctx.lineWidth = 5;
    ctx.strokeRect(x, MY - GOAL / 2, 34, GOAL);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "italic 900 46px Poppins";
  ctx.fillStyle = TEAM[0];
  ctx.fillText(score[0], W / 2 - 60, 50);
  ctx.fillStyle = TEAM[1];
  ctx.fillText(score[1], W / 2 + 60, 50);
  ctx.fillStyle = "#59645d";
  ctx.font = "700 14px Poppins";
  ctx.fillText(`FIRST TO ${WIN}`, W / 2, 50);
  ctx.font = "700 13px Poppins";
  for (const side of [0, 1]) {
    ctx.textAlign = side ? "right" : "left";
    ctx.fillStyle = TEAM[side];
    ctx.fillText(Solo.players.filter((p) => teamOf(p.id) === side).map((p) => p.name).join("  ·  ") || "—", side ? Rt : L, 50);
  }
  trail.forEach(([x, y], i) => {
    ctx.fillStyle = `rgba(255,255,255,${(i / trail.length) * 0.12})`;
    ctx.beginPath();
    ctx.arc(x, y, BALL * (i / trail.length), 0, 7);
    ctx.fill();
  });
  for (const p of Solo.players) {
    const c = car(p.id), color = TEAM[teamOf(p.id)];
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.a);
    if (c.boosting) {
      ctx.fillStyle = "#ffd23d";
      ctx.beginPath();
      ctx.moveTo(-24, -9);
      ctx.lineTo(-46 - Math.random() * 14, 0);
      ctx.lineTo(-24, 9);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(0,0,0,.4)";
    ctx.beginPath();
    ctx.roundRect(-25, -14, 52, 34, 9);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-26, -17, 52, 34, 9);
    ctx.fill();
    ctx.fillStyle = "rgba(4,16,10,.65)";
    ctx.beginPath();
    ctx.roundRect(2, -12, 15, 24, 4);
    ctx.fill();
    ctx.fillStyle = p.color;
    ctx.fillRect(-20, -4, 16, 8);
    ctx.restore();
    ctx.textAlign = "center";
    ctx.fillStyle = p.id === Solo.me.id ? "#fff" : "#b9c7be";
    ctx.font = "700 11px Poppins";
    ctx.fillText(p.name.slice(0, 10), c.x, c.y - 34);
  }
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#cfe0d5";
  ctx.beginPath();
  ctx.arc(ball.x - 5, ball.y - 5, 6, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#101812";
  ctx.beginPath();
  ctx.roundRect(W / 2 - 110, H - 28, 220, 12, 6);
  ctx.fill();
  ctx.fillStyle = "#ffd23d";
  ctx.beginPath();
  ctx.roundRect(W / 2 - 110, H - 28, 220 * boost, 12, 6);
  ctx.fill();
  ctx.fillStyle = "#59645d";
  ctx.font = "500 12px Poppins";
  ctx.textAlign = "left";
  ctx.fillText("W/S drive · A/D steer · Shift boost", L, H - 21);
  if (phase === "count") {
    ctx.textAlign = "center";
    ctx.fillStyle = "#3dff8a";
    ctx.font = "italic 900 120px Poppins";
    ctx.fillText(Math.max(1, Math.ceil(phaseAt - now())), W / 2, MY - 110);
  }
}
