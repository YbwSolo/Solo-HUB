// Quick Draw. One player draws a secret word, everyone else types guesses.
// The host owns the round: who draws, the word, the clock and the scores.
// The drawer sends their ink as they draw; the host keeps a copy for late joiners.

const W = 1280, H = 720;
const PAD = { x: 250, y: 96, w: 780, h: 540 };
const ROUND = 70, REVEAL = 5, LAPS = 2;
const INKS = ["#f2f7f3", "#3dff8a", "#ffd23d", "#ff5d5d", "#4cc9ff", "#c77dff", "#ff9f43", "#8b978f"];
const SIZES = [5, 12, 26];
const PAPER = "#0b1a11";
const WORDS = ("apple anchor arrow backpack balloon banana bridge broom bucket butterfly cactus camera campfire candle carrot castle chair cheese cherry cloud " +
  "clock compass cookie crab crown cupcake diamond dice dinosaur dolphin donut door dragon drum duck eagle earth egg elephant envelope feather fence fire fish flag " +
  "flashlight flower fork frog ghost giraffe glasses guitar hammer hat heart helicopter house igloo island jellyfish kettle key kite ladder lamp leaf lighthouse " +
  "lightning lion lock mailbox map mountain mushroom needle nest octopus owl paintbrush palm tree parachute pencil penguin piano pineapple pirate pizza planet " +
  "pumpkin pyramid rabbit rainbow robot rocket roller skate sailboat sandwich saw scarecrow scissors shark shell shoe skateboard skull snail snake snowman sock " +
  "spider spoon stairs star strawberry submarine sun sword table telescope tent toaster tooth tornado tractor train treasure tree trophy trumpet turtle umbrella " +
  "unicorn violin volcano wagon waterfall whale wheel windmill window wizard worm zebra").split(" ").reduce((list, word) => {
  // "palm tree" and "roller skate" are two-word entries.
  if ((word === "tree" && list.at(-1) === "palm") || (word === "skate" && list.at(-1) === "roller")) list[list.length - 1] += " " + word;
  else list.push(word);
  return list;
}, []);

const ctx = Solo.canvas(W, H);
const paper = document.createElement("canvas");
paper.width = PAD.w;
paper.height = PAD.h;
const ink = paper.getContext("2d");

// Shared, set by the host and sent to everyone.
let state = { phase: "wait", drawer: 0, turn: 0, turns: 0, left: 0, hint: "", word: "", scores: {}, got: [] };
// The host's own notes.
let secret = "", order = [], log = [], used = [], nextAt = 0;
// This player's own things.
let myWord = "", typed = "", feed = [], tool = { c: 0, s: 1 }, stroke = false, outbox = [], freshLine = false, last = null;

const norm = (text) => String(text).toLowerCase().replace(/[^a-z]/g, "");
const amDrawer = () => state.phase === "draw" && state.drawer === Solo.me.id;
const say = (text, color = "#8b978f") => {
  feed.push({ text, color });
  if (feed.length > 9) feed.shift();
};

function wipe() {
  ink.fillStyle = PAPER;
  ink.fillRect(0, 0, PAD.w, PAD.h);
  last = null;
}
wipe();

// One piece of ink: [colour, size, startsNewLine, x, y, x, y, ...]
function paint(part) {
  const [c, s, fresh, ...pts] = part;
  ink.strokeStyle = ink.fillStyle = INKS[c] ?? INKS[0];
  ink.lineWidth = SIZES[s] ?? SIZES[1];
  ink.lineCap = ink.lineJoin = "round";
  if (fresh || !last) {
    last = [pts[0], pts[1]];
    ink.beginPath();
    ink.arc(pts[0], pts[1], ink.lineWidth / 2, 0, 7);
    ink.fill();
  }
  ink.beginPath();
  ink.moveTo(last[0], last[1]);
  for (let i = 0; i < pts.length; i += 2) ink.lineTo(pts[i], pts[i + 1]);
  ink.stroke();
  last = [pts.at(-2), pts.at(-1)];
}

// ---------------------------------------------------------------- everyone

// What this player last saw, kept apart from `state` because the host changes `state` itself before sending it.
let seen = { phase: "wait", turn: 0 };

Solo.on("state", (next) => {
  const before = seen;
  seen = { phase: next.phase, turn: next.turn };
  state = next;
  if (next.turn !== before.turn || (next.phase === "draw" && before.phase !== "draw")) {
    wipe();
    typed = "";
    if (next.phase === "draw") {
      myWord = next.drawer === Solo.me.id ? myWord : "";
      const who = Solo.player(next.drawer);
      Solo.banner(next.drawer === Solo.me.id ? "You draw!" : `${who?.name ?? "Someone"} draws`, next.drawer === Solo.me.id ? "Draw the word. No letters or numbers." : "Type your guess and press Enter", 1600);
      Solo.sfx("pick");
    }
  }
  if (next.phase === "reveal" && before.phase === "draw") {
    say(`The word was ${next.word}.`, "#3dff8a");
    Solo.sfx(next.got.includes(Solo.me.id) || (next.drawer === Solo.me.id && next.got.length) ? "win" : "tick");
  }
  if (next.phase === "over" && before.phase !== "over") Solo.sfx("goal");
});

Solo.on("word", (word) => {
  myWord = word;
});

Solo.on("ink", (part, from) => {
  if (from !== state.drawer || state.phase !== "draw") return;
  paint(part);
  if (Solo.isHost) log.push(part);
});

Solo.on("wipe", (_, from) => {
  if (from !== state.drawer) return;
  wipe();
  if (Solo.isHost) log = [];
});

Solo.on("said", ({ id, text }) => say(`${Solo.player(id)?.name ?? "?"}: ${text}`));
Solo.on("right", ({ id, points }) => {
  say(`${Solo.player(id)?.name ?? "?"} got it! +${points}`, Solo.player(id)?.color ?? "#3dff8a");
  Solo.sfx(id === Solo.me.id ? "goal" : "pick");
});
Solo.on("close", () => say("So close!", "#ffd23d"));

Solo.on("sync", ({ parts, first }) => {
  if (first) wipe();
  parts.forEach(paint);
});

// ---------------------------------------------------------------- the host

function push() {
  Solo.emit("state", state);
}

function hintFor(word, shown) {
  const letters = [...word].map((ch, i) => (ch === " " ? -1 : i)).filter((i) => i >= 0);
  const rand = Solo.rng(word.length * 131 + state.turn * 17);
  const open = new Set();
  while (open.size < Math.min(shown, letters.length - 1)) open.add(letters[Math.floor(rand() * letters.length)]);
  return [...word].map((ch, i) => (ch === " " ? " " : open.has(i) ? ch : "_")).join("");
}

function startTurn() {
  const ids = Solo.players.map((p) => p.id).sort((a, b) => a - b);
  if (ids.length < 2) {
    state = { ...state, phase: "wait", drawer: 0 };
    return push();
  }
  if (state.phase === "wait" || state.phase === "over") {
    order = [];
    for (let lap = 0; lap < (ids.length > 4 ? 1 : LAPS); lap += 1) order.push(...ids);
    state = { ...state, turn: 0, turns: order.length, scores: {} };
  }
  let drawer = order.shift();
  while (drawer !== undefined && !ids.includes(drawer)) drawer = order.shift();
  if (drawer === undefined) return finish();
  const fresh = WORDS.filter((word) => !used.includes(word));
  secret = (fresh.length ? fresh : WORDS)[Math.floor(Math.random() * (fresh.length || WORDS.length))];
  used.push(secret);
  if (used.length > 80) used.shift();
  log = [];
  state = { ...state, phase: "draw", drawer, turn: state.turn + 1, left: ROUND, hint: hintFor(secret, 0), word: "", got: [] };
  if (drawer === Solo.me.id) myWord = secret;
  else Solo.send("word", secret, drawer);
  push();
}

function endTurn() {
  if (state.phase !== "draw") return;
  if (state.got.length) state.scores[state.drawer] = (state.scores[state.drawer] ?? 0) + 25 * state.got.length;
  state = { ...state, phase: "reveal", word: secret, left: 0 };
  nextAt = Date.now() + REVEAL * 1000;
  push();
}

function finish() {
  state = { ...state, phase: "over", drawer: 0, left: 0 };
  nextAt = Date.now() + 12000;
  push();
}

function near(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0, j = 0, miss = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    miss += 1;
    if (miss > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  return true;
}

Solo.on("guess", (text, from) => {
  if (!Solo.isHost || state.phase !== "draw" || from === state.drawer || state.got.includes(from)) return;
  const clean = String(text).slice(0, 30);
  if (norm(clean) === norm(secret)) {
    const points = 50 + Math.round(state.left) * 2;
    state.scores[from] = (state.scores[from] ?? 0) + points;
    state.got.push(from);
    Solo.emit("right", { id: from, points });
    const guessers = Solo.players.filter((p) => p.id !== state.drawer).length;
    if (state.got.length >= guessers) endTurn();
    else push();
  } else {
    Solo.emit("said", { id: from, text: clean });
    if (near(norm(clean), norm(secret))) from === Solo.me.id ? say("So close!", "#ffd23d") : Solo.send("close", 0, from);
  }
});

Solo.on("again", (_, from) => {
  if (Solo.isHost && state.phase === "over") startTurn();
});

Solo.onJoin((player) => {
  if (!Solo.isHost) return;
  if (state.phase === "wait") return void (Solo.players.length >= 2 && startTurn());
  // Someone who arrives mid-game gets their turns to draw as well.
  if (state.phase !== "over" && !order.includes(player.id) && player.id !== state.drawer) {
    const laps = Solo.players.length > 4 ? 1 : LAPS;
    for (let lap = 0; lap < laps; lap += 1) order.push(player.id);
    state.turns += laps;
    push();
  }
  Solo.send("state", state, player.id);
  for (let i = 0; i < log.length || i === 0; i += 120) Solo.send("sync", { parts: log.slice(i, i + 120), first: i === 0 }, player.id);
});

Solo.onLeave((player) => {
  if (!Solo.isHost) return;
  if (Solo.players.length < 2) {
    state = { ...state, phase: "wait", drawer: 0 };
    return push();
  }
  if (state.phase === "draw" && player.id === state.drawer) endTurn();
});

Solo.ready(() => {
  if (Solo.isHost) setTimeout(() => state.phase === "wait" && startTurn(), 1500);
  Solo.every(4, () => {
    if (!Solo.isHost) return;
    if (state.phase === "draw") {
      const before = Math.ceil(state.left);
      state.left = Math.max(0, state.left - 0.25);
      const now = Math.ceil(state.left);
      if (state.left <= 0) return endTurn();
      if (now !== before) {
        if (now === Math.round(ROUND * 0.55)) state.hint = hintFor(secret, 1);
        if (now === Math.round(ROUND * 0.3)) state.hint = hintFor(secret, 2);
        push();
      }
    } else if ((state.phase === "reveal" || state.phase === "over") && Date.now() >= nextAt) startTurn();
  });
  // The drawer sends what they drew since the last tick.
  Solo.every(15, () => {
    if (!outbox.length) return;
    const part = [tool.c, tool.s, freshLine ? 1 : 0, ...outbox];
    freshLine = false;
    outbox = [];
    Solo.send("ink", part);
    if (Solo.isHost) log.push(part);
  });
  Solo.loop(draw);
});

// ---------------------------------------------------------------- input

const inPad = () => Solo.mouse.x >= PAD.x && Solo.mouse.x <= PAD.x + PAD.w && Solo.mouse.y >= PAD.y && Solo.mouse.y <= PAD.y + PAD.h;
const swatch = (i) => ({ x: PAD.x + 16 + i * 46, y: PAD.y + PAD.h + 14, w: 38, h: 38 });
const sizeBox = (i) => ({ x: PAD.x + 420 + i * 50, y: PAD.y + PAD.h + 14, w: 42, h: 38 });
const clearBox = { x: PAD.x + PAD.w - 110, y: PAD.y + PAD.h + 14, w: 110, h: 38 };
const hit = (box) => Solo.mouse.x >= box.x && Solo.mouse.x <= box.x + box.w && Solo.mouse.y >= box.y && Solo.mouse.y <= box.y + box.h;

addEventListener("mousedown", () => {
  if (state.phase === "over") return void Solo.toHost("again", 0);
  if (!amDrawer()) return;
  for (let i = 0; i < INKS.length; i += 1) if (hit(swatch(i))) return void (tool.c = i);
  for (let i = 0; i < SIZES.length; i += 1) if (hit(sizeBox(i))) return void (tool.s = i);
  if (hit(clearBox)) {
    wipe();
    outbox = [];
    if (Solo.isHost) log = [];
    return void Solo.send("wipe", 0);
  }
  if (inPad()) {
    stroke = true;
    addPoint(true);
  }
});

addEventListener("mouseup", () => {
  if (stroke && amDrawer()) addPoint(false);
  stroke = false;
});

function addPoint(fresh) {
  const x = Math.round(Solo.clamp(Solo.mouse.x - PAD.x, 0, PAD.w)), y = Math.round(Solo.clamp(Solo.mouse.y - PAD.y, 0, PAD.h));
  if (!fresh && outbox.length >= 2 && outbox.at(-2) === x && outbox.at(-1) === y) return;
  paint([tool.c, tool.s, fresh ? 1 : 0, x, y]);
  if (fresh) {
    // Anything left from the previous line goes out first, so the two lines do not join up.
    if (outbox.length) {
      const part = [tool.c, tool.s, freshLine ? 1 : 0, ...outbox];
      Solo.send("ink", part);
      if (Solo.isHost) log.push(part);
      outbox = [];
    }
    freshLine = true;
  }
  outbox.push(x, y);
}

addEventListener("keydown", (event) => {
  if (state.phase === "over" && (event.code === "Space" || event.code === "Enter")) return void Solo.toHost("again", 0);
  if (state.phase !== "draw" || amDrawer() || state.got.includes(Solo.me.id)) return;
  if (event.key === "Enter") {
    if (typed.trim()) Solo.toHost("guess", typed.trim());
    typed = "";
  } else if (event.key === "Backspace") typed = typed.slice(0, -1);
  else if (event.key.length === 1 && /[a-zA-Z ]/.test(event.key) && typed.length < 24) typed += event.key;
  else return;
  event.preventDefault();
});

// ---------------------------------------------------------------- drawing the screen

function draw(dt, time) {
  Solo.begin();
  if (stroke && amDrawer()) addPoint(false);
  ctx.fillStyle = "#07120b";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "middle";

  // Paper
  ctx.fillStyle = "#12331f";
  ctx.beginPath();
  ctx.roundRect(PAD.x - 6, PAD.y - 6, PAD.w + 12, PAD.h + 12, 18);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(PAD.x, PAD.y, PAD.w, PAD.h, 12);
  ctx.clip();
  ctx.drawImage(paper, PAD.x, PAD.y);
  ctx.restore();

  // Word and clock
  const drawer = Solo.player(state.drawer);
  ctx.textAlign = "center";
  let top = "", sub = "";
  if (state.phase === "wait") {
    top = "QUICK DRAW";
    sub = "Needs 2 players. Invite a friend to start.";
  } else if (state.phase === "draw") {
    top = amDrawer() ? myWord.toUpperCase() : [...state.hint].join(" ").toUpperCase();
    sub = amDrawer() ? "Draw it! Pick a colour and a brush below." : state.got.includes(Solo.me.id) ? "You got it. Watch the others sweat." : `${drawer?.name ?? "Someone"} is drawing. Type your guess, Enter to send.`;
  } else if (state.phase === "reveal") {
    top = state.word.toUpperCase();
    sub = state.got.length ? `${state.got.length} guessed it` : "Nobody got it";
  } else {
    top = "FINAL SCORES";
    sub = "Click or press Space to play again";
  }
  ctx.font = "italic 900 40px Poppins";
  ctx.fillStyle = state.phase === "reveal" ? "#3dff8a" : "#f2f7f3";
  ctx.fillText(top, PAD.x + PAD.w / 2, 40);
  ctx.font = "500 14px Poppins";
  ctx.fillStyle = "#8b978f";
  ctx.fillText(sub, PAD.x + PAD.w / 2, 68);

  if (state.phase === "draw") {
    const frac = state.left / ROUND;
    ctx.fillStyle = "#0f2a1a";
    ctx.fillRect(PAD.x, PAD.y - 12, PAD.w, 4);
    ctx.fillStyle = frac < 0.2 ? "#ff5d5d" : "#3dff8a";
    ctx.fillRect(PAD.x, PAD.y - 12, PAD.w * frac, 4);
    ctx.font = "700 22px Poppins";
    ctx.textAlign = "right";
    ctx.fillStyle = frac < 0.2 ? "#ff5d5d" : "#f2f7f3";
    ctx.fillText(String(Math.ceil(state.left)), PAD.x + PAD.w, 40);
    ctx.textAlign = "left";
    ctx.fillStyle = "#59645d";
    ctx.font = "600 13px Poppins";
    ctx.fillText(`TURN ${state.turn} OF ${state.turns}`, PAD.x, 40);
  }

  // Scores, left
  ctx.textAlign = "left";
  ctx.font = "700 12px Poppins";
  ctx.fillStyle = "#59645d";
  ctx.fillText("SCORES", 28, PAD.y + 8);
  const ranked = [...Solo.players].sort((a, b) => (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0));
  ranked.forEach((p, i) => {
    const y = PAD.y + 44 + i * 46;
    ctx.fillStyle = p.id === state.drawer ? "#12331f" : "#0b1a11";
    ctx.beginPath();
    ctx.roundRect(22, y - 19, 206, 38, 10);
    ctx.fill();
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(42, y, 7, 0, 7);
    ctx.fill();
    ctx.font = "600 14px Poppins";
    ctx.fillStyle = state.got.includes(p.id) ? "#3dff8a" : "#f2f7f3";
    ctx.fillText(p.name.slice(0, 11) + (p.id === state.drawer ? " ✎" : ""), 58, y);
    ctx.textAlign = "right";
    ctx.font = "700 14px Poppins";
    ctx.fillText(String(state.scores[p.id] ?? 0), 218, y);
    ctx.textAlign = "left";
  });

  // Guesses, right
  ctx.font = "700 12px Poppins";
  ctx.fillStyle = "#59645d";
  ctx.fillText("GUESSES", 1052, PAD.y + 8);
  feed.forEach((line, i) => {
    ctx.font = "500 13px Poppins";
    ctx.fillStyle = line.color;
    ctx.fillText(line.text.slice(0, 28), 1052, PAD.y + 40 + i * 26);
  });
  if (state.phase === "draw" && !amDrawer() && !state.got.includes(Solo.me.id)) {
    ctx.fillStyle = "#0b1a11";
    ctx.strokeStyle = "#1f5c38";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(1046, PAD.y + PAD.h - 44, 212, 44, 10);
    ctx.fill();
    ctx.stroke();
    ctx.font = "600 15px Poppins";
    ctx.fillStyle = typed ? "#f2f7f3" : "#59645d";
    ctx.fillText((typed || "Type a guess") + (typed && Math.floor(time * 2) % 2 ? "|" : ""), 1060, PAD.y + PAD.h - 22);
  }

  // Tools, only for the drawer
  if (amDrawer()) {
    INKS.forEach((color, i) => {
      const b = swatch(i);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 9);
      ctx.fill();
      if (tool.c === i) {
        ctx.strokeStyle = "#3dff8a";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    });
    SIZES.forEach((size, i) => {
      const b = sizeBox(i);
      ctx.fillStyle = tool.s === i ? "#12331f" : "#0b1a11";
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 9);
      ctx.fill();
      ctx.fillStyle = "#f2f7f3";
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h / 2, Math.min(15, size / 2 + 1), 0, 7);
      ctx.fill();
    });
    ctx.fillStyle = "#0b1a11";
    ctx.beginPath();
    ctx.roundRect(clearBox.x, clearBox.y, clearBox.w, clearBox.h, 9);
    ctx.fill();
    ctx.fillStyle = "#ff5d5d";
    ctx.font = "600 13px Poppins";
    ctx.textAlign = "center";
    ctx.fillText("Clear", clearBox.x + clearBox.w / 2, clearBox.y + clearBox.h / 2);
  } else if (state.phase !== "wait") {
    ctx.textAlign = "center";
    ctx.font = "500 13px Poppins";
    ctx.fillStyle = "#59645d";
    ctx.fillText("Guess fast: the quicker you get it, the more points. The drawer scores for every correct guess.", PAD.x + PAD.w / 2, PAD.y + PAD.h + 34);
  }
}
