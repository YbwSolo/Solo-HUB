// Four in a Row. A small turn-based game to learn from and change.
// The host keeps the board. Players ask the host to drop a disc,
// the host checks it is their turn and sends the new board to everyone.

const W = 1280, H = 720, COLS = 7, ROWS = 6, CELL = 84;
const BX = (W - COLS * CELL) / 2, BY = 150;
const ctx = Solo.canvas(W, H);

let state = { board: Array(COLS * ROWS).fill(0), seats: [0, 0], turn: 0, winner: null, line: [], wins: {} };

Solo.on("state", (next) => {
  const moved = next.board.some((v, i) => v !== state.board[i]);
  state = next;
  if (moved) Solo.sfx("click");
  if (state.winner !== null) Solo.sfx(state.winner === Solo.me.id ? "win" : "lose");
});

Solo.on("drop", (col, from) => {
  if (!Solo.isHost || state.winner !== null || state.seats[state.turn] !== from) return;
  let row = ROWS - 1;
  while (row >= 0 && state.board[row * COLS + col]) row -= 1;
  if (row < 0) return;
  state.board[row * COLS + col] = state.turn + 1;
  const line = findLine(state.board, state.turn + 1);
  if (line) {
    state.winner = from;
    state.line = line;
    state.wins[from] = (state.wins[from] ?? 0) + 1;
    setTimeout(() => newGame(from), 4000);
  } else if (state.board.every(Boolean)) {
    state.winner = 0;
    setTimeout(() => newGame(0), 3000);
  } else state.turn = 1 - state.turn;
  Solo.emit("state", state);
});

function findLine(board, who) {
  for (let r = 0; r < ROWS; r += 1)
    for (let c = 0; c < COLS; c += 1)
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const cells = [0, 1, 2, 3].map((i) => [c + dc * i, r + dr * i]);
        if (cells.every(([x, y]) => x >= 0 && x < COLS && y >= 0 && y < ROWS && board[y * COLS + x] === who)) return cells.map(([x, y]) => y * COLS + x);
      }
  return null;
}

// The winner stays on. The next player in the queue takes the other seat.
function newGame(stays) {
  const ids = Solo.players.map((p) => p.id);
  if (ids.length < 2) return;
  const keep = ids.includes(stays) ? stays : ids[0];
  const others = ids.filter((id) => id !== keep);
  const last = state.seats.find((id) => id !== keep);
  const next = others[(others.indexOf(last) + 1) % others.length];
  state = { board: Array(COLS * ROWS).fill(0), seats: Math.random() < 0.5 ? [keep, next] : [next, keep], turn: 0, winner: null, line: [], wins: state.wins };
  Solo.emit("state", state);
}

Solo.onJoin((player) => {
  if (!Solo.isHost) return;
  if (!state.seats[0]) newGame(0);
  else Solo.send("state", state, player.id);
});

Solo.onLeave((player) => {
  if (Solo.isHost && state.seats.includes(player.id)) newGame(state.seats.find((id) => id !== player.id));
});

Solo.ready(() => {
  if (Solo.isHost) setTimeout(() => !state.seats[0] && newGame(0), 1500);
  Solo.loop(draw);
});

const hoverCol = () => Math.floor((Solo.mouse.x - BX) / CELL);

addEventListener("mousedown", () => {
  const col = hoverCol();
  if (col >= 0 && col < COLS && state.seats[state.turn] === Solo.me.id && state.winner === null) Solo.toHost("drop", col);
});

function draw() {
  Solo.begin();
  ctx.fillStyle = "#07120b";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "middle";
  const [a, b] = state.seats.map((id) => Solo.player(id));
  const colors = [a?.color ?? "#3dff8a", b?.color ?? "#ffd23d"];
  if (colors[0] === colors[1]) colors[1] = "#ffd23d";

  ctx.font = "italic 900 34px Poppins";
  [a, b].forEach((player, i) => {
    if (!player) return;
    ctx.textAlign = i ? "left" : "right";
    ctx.fillStyle = colors[i];
    ctx.globalAlpha = state.turn === i || state.winner !== null ? 1 : 0.4;
    ctx.fillText(`${player.name}  ${state.wins[player.id] ?? 0}`, W / 2 + (i ? 60 : -60), 60);
  });
  ctx.globalAlpha = 1;
  ctx.textAlign = "center";
  ctx.fillStyle = "#59645d";
  ctx.font = "700 16px Poppins";
  ctx.fillText("VS", W / 2, 60);

  const mine = state.seats[state.turn] === Solo.me.id && state.winner === null;
  ctx.font = "500 15px Poppins";
  ctx.fillStyle = mine ? "#3dff8a" : "#8b978f";
  let status = "Waiting for a second player";
  if (a && b) {
    if (state.winner === 0) status = "Draw";
    else if (state.winner !== null) status = `${Solo.player(state.winner)?.name ?? "Someone"} wins!`;
    else status = mine ? "Your turn. Click a column." : `${Solo.player(state.seats[state.turn])?.name}'s turn`;
  }
  ctx.fillText(status, W / 2, 108);

  ctx.fillStyle = "#0f2a1a";
  ctx.beginPath();
  ctx.roundRect(BX - 14, BY - 14, COLS * CELL + 28, ROWS * CELL + 28, 24);
  ctx.fill();
  const hover = hoverCol();
  for (let r = 0; r < ROWS; r += 1)
    for (let c = 0; c < COLS; c += 1) {
      const v = state.board[r * COLS + c];
      const x = BX + c * CELL + CELL / 2, y = BY + r * CELL + CELL / 2;
      ctx.fillStyle = v ? colors[v - 1] : mine && c === hover ? "#12331f" : "#06100a";
      ctx.beginPath();
      ctx.arc(x, y, CELL / 2 - 9, 0, 7);
      ctx.fill();
      if (state.line.includes(r * COLS + c)) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 5;
        ctx.stroke();
      }
    }
  const watching = Solo.players.filter((p) => !state.seats.includes(p.id)).map((p) => p.name);
  if (watching.length) {
    ctx.fillStyle = "#59645d";
    ctx.font = "500 13px Poppins";
    ctx.fillText(`Up next: ${watching.join(", ")}`, W / 2, H - 22);
  }
}
