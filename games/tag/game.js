// Tag. A small real-time game to learn from and change.
// Everyone moves their own player and tells the others where they are.
// The host decides who is "it" and runs the clock.

const W = 1280, H = 720, R = 22, SPEED = 300, ROUND = 60;
const ctx = Solo.canvas(W, H);
const P = {};
let it = 0, safeUntil = 0, endsAt = 0, over = true;

const now = () => performance.now() / 1000;
const get = (id) => (P[id] ||= { x: 200 + Math.random() * 880, y: 150 + Math.random() * 420, tx: 0, ty: 0, time: 0 });

Solo.on("pos", ([x, y], from) => {
  const p = get(from);
  p.tx = x;
  p.ty = y;
});

// A player says they were caught. The host checks and tells everyone.
Solo.on("caught", (_, from) => {
  if (Solo.isHost && !over && now() > safeUntil && from !== it) Solo.emit("it", from);
});

Solo.on("it", (id) => {
  it = id;
  safeUntil = now() + 1.2;
  Solo.sfx("hit");
});

Solo.on("start", ({ first, seconds }) => {
  for (const p of Object.values(P)) p.time = 0;
  it = first;
  over = false;
  endsAt = now() + seconds;
  safeUntil = now() + 2;
  Solo.banner("Run!", `${Solo.player(first)?.name ?? "Someone"} is it`, 1500);
});

Solo.on("end", (times) => {
  over = true;
  for (const [id, time] of Object.entries(times)) get(id).time = time;
  const winner = Solo.players.reduce((a, b) => (get(a.id).time <= get(b.id).time ? a : b));
  Solo.banner(`${winner.name} wins`, "Next round in a moment", 4000);
  Solo.sfx(winner.id === Solo.me.id ? "win" : "lose");
});

function startRound() {
  if (Solo.players.length < 2) return;
  const first = Solo.players[Math.floor(Math.random() * Solo.players.length)].id;
  Solo.emit("start", { first, seconds: ROUND });
}

Solo.onJoin((player) => {
  if (!Solo.isHost) return;
  if (over) startRound();
  else Solo.send("start", { first: it, seconds: endsAt - now() }, player.id);
});

Solo.onLeave((player) => {
  delete P[player.id];
  if (Solo.isHost && player.id === it && Solo.players.length > 1) Solo.emit("it", Solo.players[0].id);
});

Solo.ready(() => {
  get(Solo.me.id);
  if (Solo.isHost) setTimeout(startRound, 1500);
  Solo.every(15, () => {
    const me = get(Solo.me.id);
    Solo.send("pos", [me.x | 0, me.y | 0]);
  });
  Solo.loop(update);
});

function update(dt) {
  const me = get(Solo.me.id);
  const a = Solo.axis();
  const speed = Solo.me.id === it ? SPEED * 1.08 : SPEED;
  me.x = Solo.clamp(me.x + a.x * speed * dt, R, W - R);
  me.y = Solo.clamp(me.y + a.y * speed * dt, R + 70, H - R);

  for (const player of Solo.players) {
    if (player.id === Solo.me.id) continue;
    const p = get(player.id);
    p.x = Solo.lerp(p.x, p.tx, Math.min(1, dt * 16));
    p.y = Solo.lerp(p.y, p.ty, Math.min(1, dt * 16));
  }

  if (!over) {
    if (P[it]) P[it].time += dt;
    const tagger = P[it];
    if (tagger && it !== Solo.me.id && now() > safeUntil && Math.hypot(tagger.x - me.x, tagger.y - me.y) < R * 2) Solo.toHost("caught", 0);
    if (Solo.isHost && now() >= endsAt) {
      Solo.emit("end", Object.fromEntries(Object.entries(P).map(([id, p]) => [id, Math.round(p.time * 10) / 10])));
      setTimeout(startRound, 4500);
    }
  }
  draw();
}

function draw() {
  Solo.begin();
  ctx.fillStyle = "#07120b";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = "#f2f7f3";
  ctx.font = "italic 900 40px Poppins";
  ctx.fillText(over ? "–" : Math.max(0, Math.ceil(endsAt - now())), W / 2, 38);

  Solo.players.forEach((player, i) => {
    const p = get(player.id);
    ctx.textAlign = "left";
    ctx.font = "700 13px Poppins";
    ctx.fillStyle = player.color;
    ctx.fillText(`${player.name}  ${p.time.toFixed(1)}s`, 24 + (i % 4) * 150, 24 + Math.floor(i / 4) * 22);

    if (player.id === it) {
      ctx.strokeStyle = now() < safeUntil ? "rgba(255,255,255,.4)" : "#ff4d4d";
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, R + 10, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = player.id === it ? "#ff4d4d" : player.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, R, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#07120b";
    ctx.beginPath();
    ctx.arc(p.x - 7, p.y - 4, 4, 0, 7);
    ctx.arc(p.x + 7, p.y - 4, 4, 0, 7);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#f2f7f3";
    ctx.font = "700 12px Poppins";
    ctx.fillText(player.id === it ? `${player.name} (it)` : player.name, p.x, p.y - R - 14);
  });

  if (Solo.players.length < 2) {
    ctx.fillStyle = "#8b978f";
    ctx.font = "500 16px Poppins";
    ctx.fillText("Tag needs two players. Start a party and invite a friend.", W / 2, H / 2);
  }
}
