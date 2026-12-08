// A blank Solo Hub game: every player is a dot that everyone can see moving.
// Read SOLO_SDK.md in this folder for everything Solo can do.

const W = 1280, H = 720;
const ctx = Solo.canvas(W, H);
const P = {};
const get = (id) => (P[id] ||= { x: W / 2, y: H / 2, tx: W / 2, ty: H / 2 });

Solo.on("pos", ([x, y], from) => {
  const p = get(from);
  p.tx = x;
  p.ty = y;
});

Solo.onLeave((player) => delete P[player.id]);

Solo.ready(() => {
  Solo.every(15, () => {
    const me = get(Solo.me.id);
    Solo.send("pos", [me.x | 0, me.y | 0]);
  });
  Solo.loop(update);
});

function update(dt) {
  const me = get(Solo.me.id);
  const a = Solo.axis();
  me.x = Solo.clamp(me.x + a.x * 320 * dt, 20, W - 20);
  me.y = Solo.clamp(me.y + a.y * 320 * dt, 20, H - 20);

  Solo.begin();
  ctx.fillStyle = "#07120b";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  for (const player of Solo.players) {
    const p = get(player.id);
    if (player.id !== Solo.me.id) {
      p.x = Solo.lerp(p.x, p.tx, Math.min(1, dt * 16));
      p.y = Solo.lerp(p.y, p.ty, Math.min(1, dt * 16));
    }
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#f2f7f3";
    ctx.font = "700 12px Poppins";
    ctx.fillText(player.name, p.x, p.y - 30);
  }
}
