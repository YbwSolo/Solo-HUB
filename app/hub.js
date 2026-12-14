import { RoomClient, randomCode, relayWs, relayLabel, isLocalRelay, parseInvite, checkRelay } from "./net.js";
import { COLORS, logo, mascot, icons } from "./art.js";
import { Social } from "./social.js";

const hub = window.hub;
const $ = (selector, el = document) => el.querySelector(selector);
const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CHUNK = 120000;

const S = {
  info: null,
  settings: null,
  games: [],
  view: "home",
  party: null,
  session: null,
  chat: [],
  relayOk: null,
  template: "arena",
  autoStart: false,
  zombiesInvite: null,
  zRunning: false,
  appInvites: new Map(),
  stats: {},
  playing: new Map(),
  filter: "all",
  search: "",
  appsOpen: new Set(),
  zInstall: null,
  friend: "",
};

function toast(text, { bad = false, action = null, ms = 4500 } = {}) {
  const el = document.createElement("div");
  el.className = `toast${bad ? " bad" : ""}`;
  el.innerHTML = `<span>${esc(text)}</span>`;
  if (action) {
    const button = document.createElement("button");
    button.textContent = action.label;
    button.onclick = () => {
      el.remove();
      action.run();
    };
    el.append(button);
  }
  $("#toasts").append(el);
  setTimeout(() => el.remove(), ms);
}

function keepRender(container, html) {
  const active = document.activeElement;
  const keep = {};
  for (const input of container.querySelectorAll("[data-keep]")) keep[input.dataset.keep] = input.value;
  const focus = active && container.contains(active) ? active.dataset.keep : null;
  const scroll = container.querySelector(".chat")?.scrollTop;
  container.innerHTML = html;
  for (const input of container.querySelectorAll("[data-keep]")) if (keep[input.dataset.keep] !== undefined) input.value = keep[input.dataset.keep];
  if (focus) container.querySelector(`[data-keep="${focus}"]`)?.focus();
  const chat = container.querySelector(".chat");
  if (chat) chat.scrollTop = scroll === undefined ? chat.scrollHeight : chat.scrollHeight;
}

const myRelay = () => relayWs(S.settings.relay || S.info.defaultRelay);
const thumbOf = (game) => game?.thumb || "blank.svg";
const builtin = (id) => S.games.find((g) => g.source === "builtin" && g.id === id);
const official = (g) => g.source === "builtin" || g.source === "online";
const playersText = (g) => (g.min === g.max ? `${g.min} players` : `${g.min}–${g.max} players`);

function show(view) {
  S.view = view;
  for (const section of document.querySelectorAll(".view")) section.hidden = section.id !== `view-${view}`;
  for (const button of document.querySelectorAll("#dock button")) button.classList.toggle("on", button.dataset.view === view);
  render();
}

function render() {
  renderTop();
  if (S.view === "games") renderGames();
  if (S.view === "party") renderParty();
  if (S.view === "friends") renderFriends();
  if (S.view === "profile") renderProfile();
  if (S.view === "create") renderCreate();
  if (S.view === "howto") renderHowto();
  renderGameBar();
  social.setStatus(socialStatus());
}

function seatColors() {
  const out = new Map();
  if (!S.party) return out;
  const used = new Set();
  for (const p of [...S.party.players.values()].sort((a, b) => a.seat - b.seat)) {
    let c = Number.isInteger(p.meta?.color) ? p.meta.color : 0;
    for (let i = 0; i < 8 && used.has(c); i += 1) c = (c + 1) % 8;
    used.add(c);
    out.set(p.seat, COLORS[c]);
  }
  return out;
}

function renderTop() {
  const party = S.party;
  $("#verText").textContent = `v${S.info.version}`;
  $("#partyChip").textContent = party ? `${party.code} · ${party.players.size}` : "Party";
  $("#btnParty").classList.toggle("live", Boolean(party));
  const dot = $("#netDot");
  dot.className = `dot${party ? "" : S.relayOk === true ? "" : S.relayOk === false ? " off" : " warn"}`;
  dot.title = party ? "In a party" : S.relayOk === true ? "Online relay connected" : S.relayOk === false ? "Online relay not reachable" : "No online relay set";
  const count = $("#dockCount");
  count.hidden = !party;
  count.textContent = party ? party.players.size : "";
  $("#homePillText").textContent = party
    ? `In party ${party.code} · ${party.players.size} player${party.players.size === 1 ? "" : "s"}`
    : `${S.settings.name ? `Ready to play, ${S.settings.name}` : "Ready to play"} · v${S.info.version}`;
}

function gameCard(game) {
  const tag = game.web ? "Web game" : game.native ? "Installed game" : game.window ? (game.site ? "Online" : "Co-op") : game.source === "mine" ? "Yours" : game.source === "shared" ? `From ${esc(game.from || "a friend")}` : game.isNew ? "New" : game.template ? "Starter" : "";
  const extra = game.web
    ? `<button class="btn sm" data-act="zinstall">${S.info.zombies.installed ? "Check maps" : "Install all maps"}</button><button class="btn sm" data-act="zjoin">Join with a link</button>`
    : game.native
      ? nativeButtons(game)
      : game.source === "shared"
        ? `<button class="btn sm danger" data-act="remove" data-source="shared" data-folder="${esc(game.folder)}">Remove</button>`
        : "";
  const theirs = S.party && S.appInvites.get(game.id) && S.appInvites.get(game.id).from !== S.party.you;
  const playLabel = theirs && (!game.native || game.native.installed) && !game.native?.job ? "Join" : !game.native ? "Play" : !game.native.supported ? "Not on this computer" : game.native.job ? "Installing" : !game.native.installed ? `Install · ${sizeText(game.native.size)}` : game.native.running ? "Running" : "Play";
  return `<div class="card" data-key="${esc(game.source)}:${esc(game.folder)}">
    <div class="thumb" data-act="play"><img src="${esc(thumbOf(game))}" alt="">${tag ? `<span class="tag">${tag}</span>` : ""}</div>
    <h3>${esc(game.name)}</h3><p>${esc(game.description)}</p>${game.web && zNote() ? `<p class="note">${esc(zNote())}</p>` : ""}${(game.window || game.native) && aNote(game) ? `<p class="note">${esc(aNote(game))}</p>` : ""}
    <div class="row"><button class="btn primary" data-act="play" ${game.native && (!game.native.supported || game.native.job) ? "disabled" : ""}>${playLabel}</button>${extra}<span class="meta"><i class="dot"></i>${game.web ? "Up to 4 players" : playersText(game)}${playedText(S.stats[game.id]?.seconds) ? ` · ${playedText(S.stats[game.id].seconds)}` : ""}</span></div>
  </div>`;
}

const sizeText = (bytes) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`);

function nativeButtons(game) {
  const n = game.native;
  const web = game.site ? '<button class="btn sm" data-act="webplay">Web version</button>' : "";
  if (!n.supported) return web;
  if (n.job) return `<button class="btn sm" data-act="ncancel" data-id="${esc(game.id)}">Cancel</button>`;
  if (!n.installed) return web;
  return `${n.current ? "" : '<button class="btn sm" data-act="nupdate">Update</button>'}<button class="btn sm" data-act="nmore">Manage</button>`;
}

function nativeNote(game) {
  const n = game.native;
  if (!n.supported) return "The installed version is not made for this computer yet.";
  if (n.job) {
    const pct = n.job.total ? Math.floor((n.job.done / n.job.total) * 100) : 0;
    return n.job.phase === "download" ? `Downloading ${sizeText(n.job.done)} of ${sizeText(n.job.total)} (${pct}%)` : `Unpacking ${pct}%`;
  }
  if (n.installed && !n.current) return "An update is ready.";
  return "";
}

function aNote(game) {
  if (game.native && nativeNote(game)) return nativeNote(game);
  const invite = S.appInvites.get(game.id);
  if (invite && S.party) return invite.from === S.party.you ? `Your party can join your game${invite.info ? ` (${invite.info})` : ""}.` : `${invite.name} is hosting${invite.info ? ` ${invite.info}` : ""}. Press Join.`;
  if (game.native?.hosts && game.native.installed && S.party && !game.native.running) return "You are in a party: Play hosts a game your friends can join.";
  return game.credit || "";
}

async function playNative(game) {
  const n = game.native;
  if (!n?.supported || n.job) return;
  if (!n.installed) return askNativeInstall(game);
  const invite = S.party ? S.appInvites.get(game.id) : null;
  const join = invite && invite.from !== S.party.you ? invite.from : undefined;
  if (n.running && !join) return toast(`${game.name} is already open.`);
  try {
    await hub.native.play({ key: `${game.source}:${game.folder}`, join, host: !join && Boolean(S.party) });
    S.appsOpen.add(game.id);
    trackStart(game.id);
    document.body.classList.add("away");
    if (!join && S.party && n.hosts) toast(n.hostHelp || `Host a co-op game in ${game.name} and your party gets a Join button.`, { ms: 10000 });
    await refreshGames();
  } catch (error) {
    toast(cleanError(error) || "Could not start that game.", { bad: true });
  }
}

function askNativeInstall(game) {
  modal(`<h3>Install ${esc(game.name)}</h3><p>This is a full Windows game. Solo Hub downloads it once (${sizeText(game.native.size)}), checks the download, and keeps it in its own folder. You can remove it again from Manage.</p>${game.credit ? `<p class="note">${esc(game.credit)}</p>` : ""}
    <div class="modal-foot"><button class="btn" id="niCancel">Cancel</button><button class="btn primary" id="niGo">Install</button></div>`);
  $("#niCancel").onclick = closeModal;
  $("#niGo").onclick = async () => {
    closeModal();
    try {
      await hub.native.install({ key: `${game.source}:${game.folder}` });
      await refreshGames();
    } catch (error) {
      toast(cleanError(error) || "Could not start the install.", { bad: true });
    }
  };
}

function manageNative(game) {
  const key = `${game.source}:${game.folder}`;
  modal(`<h3>${esc(game.name)}</h3><p>Installed version ${esc(game.native.installed || "")}, ${sizeText(game.native.size)} download. The game folder is where its settings, saves and any maps or mods you add live.</p>
    <div class="modal-foot"><button class="btn danger" id="nmRemove">Uninstall</button><button class="btn" id="nmFolder">Open game folder</button><button class="btn primary" id="nmClose">Done</button></div>`);
  $("#nmClose").onclick = closeModal;
  $("#nmFolder").onclick = () => hub.native.folder({ key });
  $("#nmRemove").onclick = async () => {
    closeModal();
    try {
      await hub.native.uninstall({ key });
      toast(`${game.name} was uninstalled.`);
    } catch (error) {
      toast(cleanError(error) || "Could not uninstall.", { bad: true });
    }
    await refreshGames();
  };
}

function openApp(game, web = false) {
  if (game.native && !web) return void playNative(game);
  const invite = S.party ? S.appInvites.get(game.id) : null;
  S.appsOpen.add(game.id);
  trackStart(game.id);
  document.body.classList.add("away");
  const rel = invite && invite.from !== S.party.you ? invite.rel : undefined;
  hub.apps.open({ key: `${game.source}:${game.folder}`, rel }).catch((error) => {
    S.appsOpen.delete(game.id);
    S.playing.delete(game.id);
    if (!S.appsOpen.size && !S.zRunning) document.body.classList.remove("away");
    toast(cleanError(error) || "Could not open that game.", { bad: true });
  });
  if (!rel && S.party && S.party.players.size > 1 && !game.site) toast(`Start a co-op game in ${game.name} and your party gets a Join button.`, { ms: 7000 });
}

function zNote() {
  const z = S.zInstall;
  if (z && !z.finished) return `Installing map ${z.i} of ${z.n}: ${z.name}. ${z.text}`;
  const invite = S.zombiesInvite;
  if (invite && S.party) return invite.from === S.party.you ? "Your party can join your game." : `${invite.name} is hosting. Press Play to join.`;
  return S.info.zombies.installed ? "All maps installed." : "";
}

function openZombies() {
  const party = S.party;
  const invite = S.zombiesInvite;
  S.zRunning = true;
  trackStart("zombies");
  document.body.classList.add("away");
  if (party && invite && invite.from !== party.you) return hub.zombies.open({ url: invite.url });
  return hub.zombies.open(party && party.players.size > 1 && !invite ? { host: true } : {});
}

function askZombiesInstall() {
  modal(`<h3>Install all zombies maps</h3><p>Downloads every map once so nothing has to load in while you play. It is about 3.3 GB to download and 10 GB on disk, and takes a while. The zombies window opens and works through the maps one by one. You can close it at any time and carry on later.</p>
    <div class="modal-foot"><button class="btn" id="ziCancel">Cancel</button><button class="btn primary" id="ziGo">Install</button></div>`);
  $("#ziCancel").onclick = closeModal;
  $("#ziGo").onclick = () => {
    closeModal();
    S.zRunning = true;
    document.body.classList.add("away");
    hub.zombies.open({ install: true });
    toast("Installing in the zombies window. Leave it open until it says it is done.", { ms: 8000 });
  };
}

const big = (g) => Boolean(g.web || g.window || g.native);
const FILTERS = [
  ["all", "All", () => true],
  ["party", "Party games", (g) => official(g) && !big(g)],
  ["coop", "Co-op and bigger games", (g) => official(g) && big(g)],
  ["mine", "Yours", (g) => g.source === "mine"],
];

function playedText(seconds) {
  if (!seconds || seconds < 60) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h ? `${h}h ${m}m played` : `${m}m played`;
}

// Play time: started when a game opens, saved when it closes.
function trackStart(id) {
  if (!S.playing.has(id)) S.playing.set(id, Date.now());
}

async function trackEnd(id) {
  const started = S.playing.get(id);
  if (!started) return;
  S.playing.delete(id);
  const before = standing();
  try {
    S.stats = await hub.stats.add({ id, seconds: (Date.now() - started) / 1000 });
  } catch {}
  const after = standing();
  if (after.level > before.level) toast(after.rank !== before.rank ? `New rank: ${after.rank}. You are level ${after.level}.` : `Level up. You are level ${after.level}.`, { ms: 8000, action: { label: "Profile", run: () => show("profile") } });
  if (S.view === "profile") renderProfile();
  if (S.view === "games") renderGames();
}

function renderGames() {
  const query = S.search.trim().toLowerCase();
  const match = (g) => !query || g.name.toLowerCase().includes(query) || g.description.toLowerCase().includes(query);
  const pass = FILTERS.find(([id]) => id === S.filter)?.[2] ?? (() => true);
  const pool = S.games.filter((g) => match(g) && pass(g));
  const recent = query || S.filter !== "all" ? [] : pool.filter((g) => S.stats[g.id]?.last).sort((a, b) => S.stats[b.id].last - S.stats[a.id].last).slice(0, 3);
  const groups = [
    ["Jump back in", recent],
    ["Party games", pool.filter((g) => official(g) && !big(g))],
    ["Co-op and bigger games", pool.filter((g) => official(g) && big(g))],
    ["Yours", pool.filter((g) => g.source === "mine")],
    ["From friends", pool.filter((g) => g.source === "shared")],
  ];
  $("#gameChips").innerHTML = FILTERS.filter(([id, , test]) => id === "all" || S.games.some(test))
    .map(([id, label]) => `<button class="chip${S.filter === id ? " on" : ""}" data-act="filter" data-filter="${id}">${label}</button>`)
    .join("");
  $("#gamesBody").innerHTML =
    groups
      .filter(([, list]) => list.length)
      .map(([title, list]) => `<h2>${title}<small>${list.length}</small></h2><div class="grid">${list.map(gameCard).join("")}</div>`)
      .join("") || `<p class="empty-note">No games match that. Try a different search.</p>`;
}

function playerRows() {
  const party = S.party;
  const colors = seatColors();
  const rows = [...party.players.values()]
    .sort((a, b) => a.seat - b.seat)
    .map((p) => {
      const ms = p.seat === party.you ? party.client.rtt : p.meta?.ping;
      const kick = party.you === party.host && p.seat !== party.you ? `<button class="x" data-act="kick" data-seat="${p.seat}" title="Remove from party">✕</button>` : "";
      const old = p.meta?.v && p.meta.v !== S.info.version ? `<span class="badge you" title="Different Solo Hub version">v${esc(p.meta.v)}</span>` : "";
      return `<div class="player"><i class="sw" style="background:${colors.get(p.seat)}"></i><b>${esc(p.name)}</b>${old}${p.seat === party.host ? '<span class="badge">Host</span>' : ""}${p.seat === party.you ? '<span class="badge you">You</span>' : ""}<span class="ms">${ms == null ? "" : `${ms} ms`}</span>${kick}</div>`;
    });
  if (party.players.size < 8) rows.push('<div class="player empty">Waiting for friends to join with the code</div>');
  return rows.join("");
}

function pickable() {
  return S.games.filter((g) => !g.web && !g.window && !g.native && g.source !== "shared");
}

function descOf(game) {
  return { id: game.id, folder: game.folder, src: game.source, custom: game.source !== "builtin", name: game.name, hash: game.hash, min: game.min, max: game.max, description: game.description };
}

function localGame(desc) {
  if (!desc) return null;
  if (!desc.custom) return builtin(desc.id);
  if (S.party && S.party.you === S.party.host) return S.games.find((g) => g.source === desc.src && g.folder === desc.folder) ?? null;
  return S.games.find((g) => (g.source === "shared" || g.source === "online") && g.id === desc.id && g.hash === desc.hash) ?? null;
}

function missingPlayers() {
  const party = S.party;
  const game = party?.room.game;
  if (!game?.custom) return [];
  return [...party.players.values()].filter((p) => p.seat !== party.host && p.meta?.has !== game.hash);
}

function renderParty() {
  const body = $("#partyBody");
  const party = S.party;
  if (!party) {
    const hasRelay = Boolean(myRelay());
    const lan = S.info.lan;
    keepRender(
      body,
      `<div class="cols">
        <div class="panel">
          <h2>Start a party</h2>
          <button class="btn primary wide" data-act="create">Create party</button>
          <p class="hint">${
            hasRelay
              ? `Online through <b>${esc(relayLabel(myRelay()))}</b>. You get a code to send to your friends.`
              : lan.running
                ? `No online relay yet, so this party runs on <b>this PC</b>. Friends on your network or VPN can join.`
                : `No online relay set yet. <b>Create party</b> will host it on this PC for friends on your network, or set up the free online relay in <b>Settings</b> to play over the internet.`
          }</p>
          <div class="or">OR</div>
          <h2>Join a party</h2>
          <div class="inline"><input class="input code" data-keep="join" id="joinInput" placeholder="CODE" maxlength="120" spellcheck="false"><button class="btn" data-act="join">Join</button></div>
          <p class="hint">Paste the code or the whole invite your friend sent you.</p>
        </div>
        <div class="panel">
          <h2>How parties work</h2>
          <p class="hint" style="margin-top:0">The host picks a game and presses start, and it opens for everyone at once. When the game ends you are all back in the same lobby, ready for the next one. Games you made yourself are sent to your friends automatically.</p>
          <div class="rowline" style="margin-top:18px"><span><b>Online relay</b><br>${hasRelay ? esc(relayLabel(myRelay())) : "Not set"}</span><button class="btn sm" data-act="settings">${hasRelay ? "Change" : "Set up"}</button></div>
          <div class="rowline"><span><b>Host on this PC</b><br>${lan.running ? `On, port ${lan.port} · ${esc(lan.addresses.join(", ") || "no network")}` : "Off"}</span><button class="btn sm" data-act="lan">${lan.running ? "Turn off" : "Turn on"}</button></div>
        </div>
      </div>`,
    );
    return;
  }

  const isHost = party.you === party.host;
  const desc = party.room.game;
  const game = localGame(desc);
  const missing = missingPlayers();
  const tooFew = desc && party.players.size < desc.min;
  const tooMany = desc && party.players.size > desc.max;
  const invite = `${party.code}@${party.label}`;
  let status = "";
  if (!desc) status = isHost ? "Pick a game to play." : "Waiting for the host to pick a game.";
  else if (party.room.state === "playing") status = "Game in progress.";
  else if (missing.length) status = `Sending the game to ${missing.map((p) => p.name).join(", ")}…`;
  else if (tooFew) status = `Needs at least ${desc.min} players.`;
  else if (tooMany) status = `This game takes up to ${desc.max} players.`;
  else status = isHost ? "Everyone is ready." : "Waiting for the host to start.";
  if (desc?.custom && !isHost && !game) status = party.incoming ? `Getting the game from the host… ${Math.round((party.incoming.got / Math.max(1, party.incoming.n)) * 100)}%` : "Getting the game from the host…";

  const picker = isHost
    ? `<div class="pick">${pickable()
        .map((g) => `<button data-act="pick" data-key="${esc(g.source)}:${esc(g.folder)}" class="${desc && desc.folder === g.folder && desc.src === g.source ? "on" : ""}"><img src="${esc(thumbOf(g))}" alt=""><span>${esc(g.name)}</span></button>`)
        .join("")}</div>`
    : "";
  const now = desc
    ? `<div class="nowgame"><img src="${esc(thumbOf(game))}" alt=""><div><b>${esc(desc.name)}</b><span>${esc(desc.description || "")}</span><span>${desc.min === desc.max ? desc.min : `${desc.min}–${desc.max}`} players${desc.custom ? " · custom game" : ""}</span></div></div>`
    : "";
  const action = isHost
    ? party.room.state === "playing"
      ? `<button class="btn" data-act="end">End game</button>`
      : `<button class="btn primary" data-act="start" ${!desc || missing.length || tooFew || tooMany ? "disabled" : ""}>Start game</button>`
    : party.room.state === "playing" && game && !S.session
      ? `<button class="btn primary" data-act="rejoin">Jump in</button>`
      : "";

  keepRender(
    body,
    `<div class="cols">
      <div class="panel">
        <h2>Your party<small>${party.status === "open" ? `${party.players.size} / 8` : "reconnecting…"}</small></h2>
        <div class="codebox"><div><b>${esc(party.code)}</b><small>${esc(invite)}</small></div><button class="btn primary sm" data-act="copy" data-text="${esc(invite)}">Copy invite</button></div>
        <div class="players">${playerRows()}</div>
        <div class="inline" style="margin-top:16px"><button class="btn danger" data-act="leave">Leave party</button></div>
      </div>
      <div class="panel">
        ${S.zombiesInvite ? `<div class="zrow"><span><b>${S.zombiesInvite.from === party.you ? "You are" : `${esc(S.zombiesInvite.name)} is`} hosting Zombies Co-op</b></span>${S.zombiesInvite.from === party.you ? "" : '<button class="btn primary sm" data-act="zparty">Join</button>'}</div>` : ""}
        ${[...S.appInvites].map(([id, invite]) => `<div class="zrow"><span><b>${invite.from === party.you ? "You are" : `${esc(invite.name)} is`} hosting ${esc(S.games.find((g) => g.id === id)?.name || id)}</b>${invite.info ? ` ${esc(invite.info)}` : ""}</span>${invite.from === party.you ? "" : `<button class="btn primary sm" data-act="aparty" data-id="${esc(id)}">Join</button>`}</div>`).join("")}
        <h2>${isHost ? "Pick a game" : "Up next"}</h2>
        ${now}${picker}
        <div class="inline" style="align-items:center;justify-content:space-between;margin-bottom:22px"><span class="hint" style="margin:0">${esc(status)}</span>${action}</div>
        <div class="chat" id="chatLog">${S.chat.map((c) => (c.system ? `<i>${esc(c.text)}</i><br>` : `<b style="color:${c.color}">${esc(c.name)}</b> ${esc(c.text)}<br>`)).join("")}</div>
        <div class="inline"><input class="input" data-keep="chat" id="chatInput" placeholder="Say something" maxlength="200"><button class="btn" data-act="chat">Send</button></div>
      </div>
    </div>`,
  );
}

const TEMPLATES = [
  ["arena", "Real-time arena", "Everyone moves at once. Starts as a game of tag."],
  ["board", "Turn-based board", "Players take turns. Starts as four in a row."],
  ["blank", "Blank", "Just the canvas, players and the game loop."],
];

function renderCreate() {
  const mine = S.games.filter((g) => g.source === "mine");
  keepRender(
    $("#createBody"),
    `<div class="cols">
      <div class="panel">
        <h2>New game</h2>
        <label class="field"><span>Name</span><input class="input" data-keep="newname" id="newName" placeholder="My game" maxlength="32"></label>
        <label class="field"><span>Start from</span></label>
        <div class="tpls">${TEMPLATES.map(([id, name, text]) => `<button class="tpl${S.template === id ? " on" : ""}" data-act="tpl" data-id="${id}"><b>${name}</b><span>${text}</span></button>`).join("")}</div>
        <button class="btn primary wide" data-act="newgame">Create game</button>
        <p class="hint">Your games live in <b>${esc(S.info.gamesDir)}</b>. Each one is a folder with an <b>index.html</b>, a <b>game.js</b> and a <b>game.json</b>. Edit the files in any editor and the game reloads when you save.</p>
        <p class="hint">Every new game comes with <b>SOLO_SDK.md</b>. Hand that file to Claude along with your idea and you get a game that drops straight into this folder.</p>
      </div>
      <div class="panel">
        <h2>My games<small>${mine.length}</small></h2>
        ${
          mine.length
            ? mine
                .map(
                  (g) => `<div class="mygame" data-key="mine:${esc(g.folder)}"><img src="${esc(thumbOf(g))}" alt=""><div class="info"><b>${esc(g.name)}</b><div class="acts">
                  <button class="btn sm primary" data-act="play">Play</button><button class="btn sm" data-act="test2">Test with 2 players</button><button class="btn sm" data-act="folder">Open folder</button><button class="btn sm" data-act="export">Export</button><button class="btn sm danger" data-act="remove" data-source="mine" data-folder="${esc(g.folder)}">Delete</button></div></div></div>`,
                )
                .join("")
            : `<div class="empty-note">Nothing here yet. Create a game on the left, then press <b>Test with 2 players</b> to see it running in two windows on this PC.</div>`
        }
        <h2 style="margin-top:28px">The whole multiplayer API</h2>
        <pre class="code">Solo.ready(() => {            <i>// connected, players known</i>
  Solo.me                     <i>// { id, name, color }</i>
  Solo.players                <i>// everyone in the game</i>
  Solo.isHost                 <i>// one player runs the rules</i>
});
Solo.send("move", { x, y });  <i>// to everyone else</i>
Solo.emit("score", data);     <i>// to everyone, you included</i>
Solo.toHost("shoot", data);   <i>// to whoever is host</i>
Solo.on("move", (data, from) => { ... });
Solo.onJoin((player) => { ... });
Solo.onLeave((player) => { ... });</pre>
      </div>
    </div>`,
  );
}

function renderHowto() {
  const steps = [
    ["Pick a name", "Open <b>Settings</b> and type the name your friends will see. Choose your colour while you are there."],
    ["Start a party", "Go to <b>Party</b> and press <b>Create party</b>. Press <b>Copy invite</b> and send it to your friends on Discord."],
    ["Friends join", "They install Solo Hub, open <b>Party</b>, paste the invite and press <b>Join</b>. Up to 8 of you fit in one party."],
    ["Host picks the game", "The host picks a game and presses <b>Start game</b>. It opens for everybody at the same moment. <b>Esc</b> opens the menu, <b>F11</b> goes full screen."],
    ["Zombies Co-op", "Press <b>Install all maps</b> once so nothing loads in while you play. In a party, the first of you to press <b>Play</b> hosts and everyone else gets a <b>Join</b> button. Not in a party: host from the Co-op card in the corner, copy the link, and friends paste it into <b>Join with a link</b>. Up to 4 players."],
    ["Friends", "Open <b>Friends</b>, copy your friend code and send it to a mate. Once they add you, you can message each other and press <b>Invite</b> to pull them straight into your party."],
    ["Make your own", "<b>Create</b> gives you a working multiplayer game to change. When you start it in a party, your friends receive it automatically."],
  ];
  $("#howtoBody").innerHTML = `<div class="steps">${steps.map(([title, text], i) => `<div class="step"><div class="n">${i + 1}</div><div><b>${title}</b><span>${text}</span></div></div>`).join("")}</div>`;
}

// An invite into a game with its own window: "app:<game id>:<page of the game that joins>".
function appInvite(text) {
  const match = /^app:([a-z0-9-]{1,40}):([\w./?=&%+~-]{1,100})$/.exec(String(text ?? ""));
  const game = match && !match[2].includes("..") ? S.games.find((g) => g.id === match[1] && g.window && !g.site) : null;
  return game ? { game, rel: match[2] } : null;
}
function joinAppInvite(text) {
  const invite = appInvite(text);
  if (!invite) return toast("That game is not on this Solo Hub yet. Give it a minute to update.", { bad: true });
  hub.apps.open({ key: `${invite.game.source}:${invite.game.folder}`, rel: invite.rel }).catch((error) => toast(String(error.message || error), { bad: true }));
}
let friendsTold = "";
function tellGamesFriends() {
  const list = [...social.friends.values()].map((f) => ({ code: f.code, name: f.name, online: Boolean(f.online), status: f.status ?? "" }));
  const key = JSON.stringify(list);
  if (key === friendsTold) return;
  friendsTold = key;
  hub.apps.friends(list);
}

const social = new Social(
  () => {
    updateUnread();
    tellGamesFriends();
    if (S.view === "friends") renderFriends();
  },
  (event) => {
    const name = event.friend?.name ?? "A friend";
    if (event.kind === "request") toast(`${name} wants to be friends.`, { ms: 12000, action: { label: "Open", run: () => show("friends") } });
    else if (event.kind === "friend") toast(`You and ${name} are friends now.`);
    else if (event.kind === "sent") toast(`Friend request sent to ${name}.`);
    else if (event.kind === "dm" && !(S.view === "friends" && S.friend === event.friend?.code)) toast(`${name}: ${String(event.text).slice(0, 120)}`, { action: { label: "Reply", run: () => openChat(event.friend.code) } });
    else if (event.kind === "invite" && String(event.party).startsWith("app:")) {
      // Straight into a game. If they have it open the game shows the pop-up too; Join here opens it for them.
      const invite = appInvite(event.party);
      if (invite) hub.apps.invited({ id: invite.game.id, name, rel: invite.rel });
      toast(`${name} invited you to their ${invite?.game.name ?? event.game ?? "game"}.`, { ms: 30000, action: { label: "Join", run: () => joinAppInvite(event.party) } });
    } else if (event.kind === "invite") toast(`${name} invited you to their party.`, { ms: 30000, action: { label: "Join", run: () => joinParty(event.party) } });
    else if (event.kind === "error") toast({ no_user: "Nobody has that friend code. They need to open Solo Hub once first.", self: "That is your own code.", already: "You are already friends.", offline: "They are offline, so the invite was not sent." }[event.code] ?? "That did not work.", { bad: true });
  },
);

function updateUnread() {
  const badge = $("#dockUnread");
  badge.hidden = !social.unreadTotal;
  badge.textContent = social.unreadTotal || "";
}

// ---- profile and rank: earned by playing, kept in the player's own data folder, so it survives every update ----
const RANKS = [
  [1, "Newcomer", "#8b978f"],
  [3, "Regular", "#3dff8a"],
  [6, "Grinder", "#4cc9ff"],
  [10, "Veteran", "#c77dff"],
  [15, "Elite", "#ffd23d"],
  [22, "Legend", "#ff9f43"],
  [30, "Mythic", "#ff4d8d"],
];
const playedGames = () => Object.entries(S.stats).filter(([id, e]) => id[0] !== "_" && e && typeof e === "object");
// 10 XP a minute played, 20 for every game started, 100 the first time you try each game.
function xpTotal() {
  let xp = 0;
  for (const [, e] of playedGames()) xp += Math.floor((e.seconds || 0) / 60) * 10 + (e.plays || 0) * 20 + 100;
  return xp;
}
const levelStart = (level) => 100 * level * (level - 1);
const levelFor = (xp) => Math.max(1, Math.floor((1 + Math.sqrt(1 + xp / 25)) / 2));
const rankFor = (level) => [...RANKS].reverse().find(([from]) => level >= from);
function standing() {
  const xp = xpTotal();
  const level = levelFor(xp);
  const [, rank, color] = rankFor(level);
  const next = RANKS.find(([from]) => from > level);
  return { xp, level, rank, color, into: xp - levelStart(level), span: levelStart(level + 1) - levelStart(level), next: next ? { level: next[0], name: next[1] } : null };
}
const longTime = (seconds) => {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

function renderProfile() {
  const me = standing();
  const games = playedGames().sort((a, b) => (b[1].seconds || 0) - (a[1].seconds || 0));
  const total = games.reduce((sum, [, e]) => sum + (e.seconds || 0), 0);
  const plays = games.reduce((sum, [, e]) => sum + (e.plays || 0), 0);
  const nameOf = (id) => S.games.find((g) => g.id === id)?.name || (id === "zombies" ? "Zombies Co-op" : id);
  const since = S.stats._since ? new Date(S.stats._since).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "";
  const color = COLORS[S.settings.color] || COLORS[0];
  $("#profileBody").innerHTML = `
    <div class="cols">
      <div class="panel profile-card">
        <div class="profile-top">
          <div class="avatar" style="--c:${color}">${esc((S.settings.name || "?").slice(0, 1).toUpperCase())}</div>
          <div><h2 style="margin:0">${esc(S.settings.name || "Player")}</h2><span class="rank" style="--c:${me.color}">${esc(me.rank)} · Level ${me.level}</span></div>
          <button class="btn sm" data-act="settings" style="margin-left:auto">Edit</button>
        </div>
        <div class="xpbar"><i style="width:${Math.min(100, (me.into / me.span) * 100).toFixed(1)}%;background:${me.color}"></i></div>
        <p class="note">${me.into} / ${me.span} XP to level ${me.level + 1}${me.next ? ` · ${esc(me.next.name)} at level ${me.next.level}` : ""}</p>
        <h2>Your code</h2>
        <div class="codebox"><div><b style="font-size:22px;letter-spacing:4px">${esc(pretty(S.info.code))}</b><small>It never changes. Friends add you with it.</small></div><button class="btn primary sm" data-act="copycode" data-text="${esc(S.info.code)}">Copy</button></div>
        <h2>Keep it safe</h2>
        <p class="note">Your profile lives on this computer and updates never touch it. A backup lets you move it to another computer with the same code, friends and rank.</p>
        <div class="row"><button class="btn sm" data-act="profile-export">Back up profile</button><button class="btn sm" data-act="profile-import">Restore a backup</button></div>
      </div>
      <div class="panel">
        <div class="stats3"><div><b>${longTime(total)}</b><small>played</small></div><div><b>${plays}</b><small>games started</small></div><div><b>${games.length}</b><small>games tried</small></div></div>
        ${since ? `<p class="note">Playing since ${esc(since)}</p>` : ""}
        <h2>How you rank up</h2>
        <p class="note">10 XP for every minute you play, 20 for every game you start, and 100 the first time you try a game.</p>
        <div class="ranks">${RANKS.map(([from, name, c]) => `<span class="${me.level >= from ? "got" : ""}" style="--c:${c}">${esc(name)}<small>Lv ${from}</small></span>`).join("")}</div>
        <h2>Your games</h2>
        ${games.length ? `<table class="played">${games.map(([id, e]) => `<tr><td>${esc(nameOf(id))}</td><td>${longTime(e.seconds || 0)}</td><td>${e.plays || 0} play${e.plays === 1 ? "" : "s"}</td></tr>`).join("")}</table>` : `<p class="note">Nothing yet. Play something and it shows up here.</p>`}
      </div>
    </div>`;
}

function socialStatus() {
  const lv = `Lv ${standing().level}`;
  const doing = socialDoing();
  return doing ? `${lv} · ${doing}` : lv;
}

function socialDoing() {
  if (S.zRunning) return "In Zombies";
  if (S.appsOpen.size) return `In ${S.games.find((g) => S.appsOpen.has(g.id))?.name || "a game"}`;
  if (S.session) return `Playing ${S.session.game.name}`;
  if (S.party) return `In a party (${S.party.players.size})`;
  return "";
}

async function startSocial() {
  const relay = myRelay();
  const body = relay ? await checkRelay(relay) : null;
  if (body?.social && S.settings.name) social.start(relay, S.settings.uid, S.settings.name);
  else {
    social.stop();
    social.available = false;
  }
  if (S.view === "friends") renderFriends();
}

function openChat(code) {
  S.friend = code;
  social.read(code);
  updateUnread();
  show("friends");
}

async function inviteFriend(code) {
  const party = S.party ?? (await createParty());
  if (!party) return;
  social.invite(code, `${party.code}@${party.label}`, party.room.game?.name ?? "");
  toast(`Invite sent to ${social.friends.get(code)?.name ?? "your friend"}.`);
}

const pretty = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function renderFriends() {
  const body = $("#friendsBody");
  if (!social.connected) {
    body.innerHTML = `<div class="empty-note">${social.available ? "Connecting to the relay…" : "Friends need the online relay. Once Solo Hub is connected to it (the dot by the version number turns green), your friend code shows up here."}</div>`;
    return;
  }
  const friends = [...social.friends.values()].sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  if (S.friend && !social.friends.has(S.friend)) S.friend = "";
  const current = social.friends.get(S.friend);
  if (current) social.read(current.code);
  updateUnread();
  const log = current ? social.chat(current.code) : [];
  keepRender(
    body,
    `<div class="cols">
      <div class="panel">
        <h2>Your friend code</h2>
        <div class="codebox"><div><b style="font-size:22px;letter-spacing:4px">${esc(pretty(social.code))}</b><small>Send this to a friend so they can add you</small></div><button class="btn primary sm" data-act="copycode" data-text="${esc(pretty(social.code))}">Copy</button></div>
        <div class="inline" style="margin:16px 0 6px"><input class="input code" data-keep="addfriend" id="addFriend" placeholder="FRIEND CODE" maxlength="12" spellcheck="false"><button class="btn" data-act="addfriend">Add</button></div>
        ${social.requests.length ? `<h2 style="margin-top:22px">Requests<small>${social.requests.length}</small></h2>${social.requests.map((r) => `<div class="friend" style="cursor:default"><span class="dot"></span><div class="who"><b>${esc(r.name)}</b><small>wants to be friends</small></div><button class="btn sm primary" data-act="accept" data-code="${esc(r.code)}">Accept</button><button class="btn sm" data-act="decline" data-code="${esc(r.code)}">No</button></div>`).join("")}` : ""}
        <h2 style="margin-top:22px">Friends<small>${friends.filter((f) => f.online).length} online</small></h2>
        ${
          friends.length
            ? friends
                .map(
                  (f) => `<div class="friend${f.code === S.friend ? " on" : ""}" data-act="chatwith" data-code="${esc(f.code)}"><span class="dot${f.online ? "" : " off"}"></span><div class="who"><b>${esc(f.name)}</b><small>${f.online ? esc(f.status || "Online") : "Offline"}</small></div>${social.unread[f.code] ? `<span class="n">${social.unread[f.code]}</span>` : ""}${f.online ? `<button class="btn sm" data-act="invitefriend" data-code="${esc(f.code)}">Invite</button>` : ""}</div>`,
                )
                .join("")
            : `<div class="empty-note">No friends yet. Swap codes with someone and add them above.</div>`
        }
      </div>
      <div class="panel">
        ${
          current
            ? `<div class="inline" style="align-items:center;justify-content:space-between;margin-bottom:16px"><h2 style="margin:0">${esc(current.name)}<small>${current.online ? esc(current.status || "Online") : "Offline"}</small></h2><span style="display:flex;gap:6px">${current.online ? `<button class="btn sm primary" data-act="invitefriend" data-code="${esc(current.code)}">Invite to party</button>` : ""}<button class="btn sm danger" data-act="unfriend" data-code="${esc(current.code)}">Remove</button></span></div>
          <div class="dmlog chat">${log.map((m) => `<div class="dm${m.from === "me" ? " me" : ""}">${m.invite ? `${String(m.invite).startsWith("app:") ? `Invited you to their ${esc(m.game || "game")}` : `Invited you to a party${m.game ? ` playing ${esc(m.game)}` : ""}`}<br><button class="btn sm primary" data-act="joininvite" data-text="${esc(m.invite)}">Join</button>` : esc(m.text)}<small>${clock(m.at)}</small></div>`).join("") || '<span class="hint" style="margin:auto">Say hello.</span>'}</div>
          <div class="inline"><input class="input" data-keep="dm" id="dmInput" placeholder="Message ${esc(current.name)}" maxlength="500"><button class="btn" data-act="senddm">Send</button></div>
          ${current.online ? "" : '<p class="hint">They are offline. Messages are delivered when they next open Solo Hub.</p>'}`
            : `<div class="empty-note">Pick a friend on the left to message them or invite them to your party.</div>`
        }
      </div>
    </div>`,
  );
}

function sendDm() {
  const input = $("#dmInput");
  const text = input?.value.trim();
  if (!text || !S.friend) return;
  input.value = "";
  social.message(S.friend, text);
}

function renderGameBar() {
  const session = S.session;
  if (!session) return;
  $("#gameTitle").textContent = session.game.name;
  const colors = seatColors();
  $("#gameDots").innerHTML = S.party ? [...S.party.players.values()].sort((a, b) => a.seat - b.seat).map((p) => `<i style="background:${colors.get(p.seat)}" title="${esc(p.name)}"></i>`).join("") : "";
  $("#gamePing").textContent = S.party?.client.rtt != null ? `${S.party.client.rtt} ms` : S.party ? "" : "Solo";
}

function modal(html) {
  $("#modalCard").innerHTML = html;
  $("#modal").hidden = false;
  $("#modalCard").querySelector("input")?.focus();
}
function closeModal() {
  $("#modal").hidden = true;
}

function openSettings() {
  const s = S.settings;
  const z = S.info.zombies;
  modal(`<h3>Settings</h3><p>Saved on this PC.</p>
    <label class="field"><span>Your name</span><input class="input" id="setName" maxlength="16" value="${esc(s.name)}" placeholder="Name"></label>
    <label class="field"><span>Colour</span><div class="swatches" id="setColor">${COLORS.map((c, i) => `<button data-i="${i}" class="${s.color === i ? "on" : ""}" style="background:${c}"></button>`).join("")}</div></label>
    <h4>Online play</h4>
    <label class="field"><span>Online relay</span><div class="inline"><input class="input" id="setRelay" value="${esc(s.relay)}" placeholder="${esc(S.info.defaultRelay || "solo-hub-relay.yourname.workers.dev")}" spellcheck="false"><button class="btn" id="setRelayTest">Test</button></div><div class="status" id="relayStatus"></div></label>
    <p class="hint" style="margin-top:-6px">${S.info.defaultRelay ? `Leave this empty to use the hub's own relay, <b>${esc(S.info.defaultRelay)}</b>.` : "The relay passes messages between you and your friends. It is free on your own Cloudflare account: run <b>Deploy relay.bat</b> from the relay folder once and paste the address here. Your invites carry it, so friends never have to type it."}</p>
    <div class="rowline" style="margin-top:16px"><span><b>Host on this PC</b><br>${S.info.lan.running ? `On, port ${S.info.lan.port} · ${esc(S.info.lan.addresses.join(", "))}` : "For the same network or a VPN like Tailscale"}</span><button class="btn sm" id="setLan">${S.info.lan.running ? "Turn off" : "Turn on"}</button></div>
    <h4>Zombies Co-op</h4>
    <div class="rowline" style="border-top:0;padding-top:0"><span><b>Co-op add-on ${esc(z.version)}</b><br>${z.custom ? "Newer than the built-in one" : "Built in"}. It updates itself when the game site changes. You can also load a coop.js by hand.</span><span style="display:flex;gap:6px"><button class="btn sm" id="setAddon">Load file</button>${z.custom ? '<button class="btn sm" id="setAddonReset">Reset</button>' : ""}</span></div>
    <div class="rowline"><span><b>Uncapped frame rate</b><br>${s.zombiesUncapped === false ? "Off. Frames follow your monitor." : "On. Zombies draws as many frames as your PC can manage."} Applies the next time zombies opens.</span><button class="btn sm" data-act="uncap">${s.zombiesUncapped === false ? "Turn on" : "Turn off"}</button></div>
    <div class="modal-foot"><button class="btn" id="setCancel">Cancel</button><button class="btn primary" id="setSave">Save</button></div>`);
  let color = s.color;
  $("#setColor").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    color = Number(b.dataset.i);
    for (const x of $("#setColor").children) x.classList.toggle("on", x === b);
  };
  const testRelay = async () => {
    const ws = relayWs($("#setRelay").value);
    const el = $("#relayStatus");
    if (!ws) {
      el.className = "status";
      el.textContent = "";
      return null;
    }
    el.className = "status";
    el.textContent = "Checking…";
    const ok = await checkRelay(ws);
    el.className = `status ${ok ? "ok" : "bad"}`;
    el.textContent = ok ? `Connected${ok.zombies ? ". Zombies Co-op will use it too." : "."}` : "Could not reach a Solo Hub relay at that address.";
    return ok;
  };
  $("#setRelayTest").onclick = testRelay;
  $("#setLan").onclick = async () => {
    await toggleLan();
    openSettings();
  };
  $("#setAddon").onclick = async () => {
    try {
      const version = await hub.zombies.pickAddon();
      if (!version) return;
      S.info = await hub.info();
      toast(`Zombies add-on ${version} loaded.`);
      openSettings();
    } catch (error) {
      toast(cleanError(error), { bad: true });
    }
  };
  if ($("#setAddonReset"))
    $("#setAddonReset").onclick = async () => {
      await hub.zombies.resetAddon();
      S.info = await hub.info();
      openSettings();
    };
  $("#setCancel").onclick = closeModal;
  $("#setSave").onclick = async () => {
    const before = S.settings;
    S.settings = await hub.settings.set({ name: $("#setName").value, color, relay: $("#setRelay").value });
    closeModal();
    if (S.party && (before.name !== S.settings.name || before.color !== S.settings.color)) {
      S.party.client.name = S.settings.name || "Player";
      S.party.client.control({ t: "meta", name: S.party.client.name, meta: { color: S.settings.color } });
    }
    refreshRelay();
    render();
  };
}

function askName(then) {
  modal(`<h3>Welcome to Solo Hub</h3><p>What should your friends call you?</p>
    <label class="field"><span>Your name</span><input class="input" id="firstName" maxlength="16" placeholder="Name"></label>
    <div class="modal-foot"><button class="btn primary" id="firstSave">Let's go</button></div>`);
  const save = async () => {
    const name = $("#firstName").value.trim();
    if (!name) return;
    S.settings = await hub.settings.set({ name });
    closeModal();
    render();
    startSocial();
    then?.();
  };
  $("#firstSave").onclick = save;
  $("#firstName").addEventListener("keydown", (e) => {
    if (e.key === "Enter") save();
  });
}

function askZombiesLink() {
  modal(`<h3>Join a zombies game</h3><p>Paste the invite link your friend copied from their Co-op card.</p>
    <label class="field"><span>Invite link</span><input class="input" id="zLink" placeholder="https://vel.gg/bsz#coop=join..." spellcheck="false"></label>
    <div class="modal-foot"><button class="btn" id="zCancel">Cancel</button><button class="btn primary" id="zGo">Join</button></div>`);
  $("#zCancel").onclick = closeModal;
  $("#zGo").onclick = () => {
    const link = $("#zLink").value.trim();
    if (!link.startsWith(`${S.info.zombies.origin}/`)) return toast("That is not a zombies invite link.", { bad: true });
    closeModal();
    S.zRunning = true;
    document.body.classList.add("away");
    hub.zombies.open({ url: link });
  };
}

const cleanError = (error) => String(error?.message ?? error).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

async function refreshGames() {
  S.games = await hub.games.list();
  const strip = S.games.filter(official).slice(0, 5);
  $("#madeIcons").innerHTML = strip.map((g) => `<button title="${esc(g.name)}" data-key="${esc(g.source)}:${esc(g.folder)}"><img src="${esc(thumbOf(g))}" alt=""></button>`).join("");
  const tiles = S.games.filter((g) => g.thumb);
  $("#collage").innerHTML = Array.from({ length: 12 }, (_, i) => `<img src="${esc(tiles[i % Math.max(1, tiles.length)]?.thumb ?? "blank.svg")}" alt="">`).join("");
  render();
}

async function refreshRelay() {
  const ws = myRelay();
  S.relayOk = ws ? Boolean(await checkRelay(ws)) : null;
  renderTop();
  startSocial();
}

async function toggleLan() {
  S.info.lan = S.info.lan.running ? await hub.lan.stop() : await hub.lan.start(S.settings.lanPort);
  render();
}

function systemChat(text) {
  S.chat.push({ system: true, text });
  if (S.chat.length > 80) S.chat.shift();
}

async function createParty(forceLocal = false) {
  if (S.party) return S.party;
  if (!S.settings.name) return void askName(() => createParty(forceLocal));
  let relay = forceLocal ? "" : myRelay();
  const own = !relay;
  if (own) {
    if (!S.info.lan.running) {
      try {
        S.info.lan = await hub.lan.start(S.settings.lanPort);
      } catch (error) {
        return void toast(`Could not host on this PC: ${cleanError(error)}`, { bad: true });
      }
    }
    relay = `ws://127.0.0.1:${S.info.lan.port}`;
  }
  const label = own && !forceLocal && S.info.lan.addresses[0] ? `${S.info.lan.addresses[0]}:${S.info.lan.port}` : relayLabel(relay);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const result = await connectParty(relay, randomCode(), "create", label);
    if (result === "ok") return S.party;
    if (result !== "taken") {
      toast(result === "unreachable" ? "Could not reach the relay. Check Settings." : `Could not create the party (${result}).`, { bad: true });
      return null;
    }
  }
  return null;
}

async function joinParty(text) {
  if (String(text).startsWith("app:")) return joinAppInvite(text);
  const invite = parseInvite(text);
  if (!invite) return toast("That does not look like a party code.", { bad: true });
  if (!S.settings.name) return askName(() => joinParty(text));
  const relay = invite.relay || myRelay() || (S.info.lan.running ? `ws://127.0.0.1:${S.info.lan.port}` : "");
  if (!relay) return toast("Paste the whole invite (CODE@address), or set the online relay in Settings.", { bad: true });
  if (S.party) leaveParty(true);
  const result = await connectParty(relay, invite.code, "join");
  if (result === "ok") {
    if (invite.relay && !isLocalRelay(invite.relay) && !myRelay()) {
      S.settings = await hub.settings.set({ relay: relayLabel(invite.relay) });
      refreshRelay();
    }
    show("party");
    return;
  }
  const reasons = { no_room: "No party with that code. It may have ended.", full: "That party is full.", unreachable: "Could not reach that party's relay." };
  toast(reasons[result] ?? `Could not join (${result}).`, { bad: true });
}

function connectParty(relay, code, mode, label = relayLabel(relay)) {
  return new Promise((resolve) => {
    let settled = false;
    const party = {
      code,
      relay,
      label,
      you: 0,
      host: 0,
      players: new Map(),
      room: { game: null, state: "lobby", run: 0 },
      status: "connecting",
      incoming: null,
      packs: new Map(),
      sending: new Set(),
      lastPing: null,
    };
    party.client = new RoomClient({
      relay,
      code,
      mode,
      name: S.settings.name || "Player",
      uid: S.settings.uid,
      on: {
        control: (m) => {
          if (m.t === "welcome") {
            const first = !settled;
            party.you = m.you;
            party.host = m.host;
            party.players = new Map(m.players.map((p) => [p.seat, p]));
            party.room = m.room ?? { game: null, state: "lobby", run: 0 };
            party.status = "open";
            if (first) {
              S.party = party;
              S.chat = [];
              systemChat(mode === "create" ? "Party created. Send your friends the invite." : "You joined the party.");
              settled = true;
              resolve("ok");
            }
            party.client.control({ t: "meta", meta: { color: S.settings.color, v: S.info.version } });
            syncGame();
            render();
            return;
          }
          if (S.party === party) onControl(m);
        },
        frame: (from, body) => S.party === party && onFrame(from, body),
        state: (state) => {
          party.status = state;
          if (S.party === party) render();
        },
        fatal: (reason) => {
          if (!settled) {
            settled = true;
            return resolve(reason);
          }
          if (S.party !== party) return;
          dropParty();
          const reasons = { kicked: "The host removed you from the party.", replaced: "Solo Hub joined this party from another window.", lost: "Lost the connection to the party.", no_room: "The party ended." };
          toast(reasons[reason] ?? "The party ended.", { bad: true });
        },
      },
    });
    party.client.connect();
  });
}

function dropParty() {
  const party = S.party;
  if (!party) return;
  party.client.close();
  S.party = null;
  S.zombiesInvite = null;
  S.appInvites.clear();
  S.autoStart = false;
  if (S.session?.mode === "party") closeSession();
  render();
}

function leaveParty(silent = false) {
  if (!S.party) return;
  dropParty();
  if (!silent) toast("You left the party.");
}

function onControl(m) {
  const party = S.party;
  if (m.t === "join") {
    party.players.set(m.p.seat, m.p);
    if (!m.again) systemChat(`${m.p.name} joined.`);
    if (S.zombiesInvite?.from === party.you) party.client.send(String(m.p.seat), "H" + JSON.stringify({ t: "zinvite", url: S.zombiesInvite.url }));
    for (const [id, invite] of S.appInvites) if (invite.from === party.you) party.client.send(String(m.p.seat), "H" + JSON.stringify(invite.rel ? { t: "ainvite", id, rel: invite.rel } : { t: "ninvite", id, info: invite.info || "" }));
  } else if (m.t === "leave") {
    const gone = party.players.get(m.seat);
    party.players.delete(m.seat);
    party.sending.delete(m.seat);
    if (gone) systemChat(`${gone.name} left.`);
    if (S.zombiesInvite?.from === m.seat) S.zombiesInvite = null;
    for (const [id, invite] of S.appInvites) if (invite.from === m.seat) S.appInvites.delete(id);
    hub.tunnel.drop(m.seat);
    const wasHost = party.host;
    party.host = m.host;
    if (wasHost !== m.host) {
      systemChat(`${party.players.get(m.host)?.name ?? "Someone"} is the host now.`);
      if (party.you === m.host && party.room.state === "playing") {
        setRoom({ state: "lobby" });
        toast("The host left, so the game ended. You are the host now.");
      }
    }
  } else if (m.t === "meta") {
    const p = party.players.get(m.seat);
    if (p) {
      p.meta = m.meta;
      p.name = m.name;
    }
  } else if (m.t === "room") {
    party.room = m.data ?? { game: null, state: "lobby", run: 0 };
    syncGame();
  }
  pushPlayers();
  maybeAutoStart();
  render();
}

function setRoom(patch) {
  const party = S.party;
  if (!party || party.you !== party.host) return;
  party.room = { ...party.room, ...patch };
  party.client.control({ t: "room", data: party.room });
  syncGame();
  render();
}

function onFrame(from, body) {
  const kind = body[0];
  if (kind === "U") return void hub.tunnel.in({ from, d: body.slice(1) });
  if (kind === "G") {
    const session = S.session;
    if (!session || session.mode !== "party") return;
    const message = { solo: 1, t: "msg", from, d: body.slice(1) };
    if (session.ready) session.post(message);
    else session.queue.push(message);
    return;
  }
  if (kind !== "H") return;
  let m;
  try {
    m = JSON.parse(body.slice(1));
  } catch {
    return;
  }
  const party = S.party;
  const sender = party.players.get(from);
  if (m.t === "chat" && sender) {
    S.chat.push({ name: sender.name, color: seatColors().get(from), text: String(m.text).slice(0, 200) });
    if (S.chat.length > 80) S.chat.shift();
    if (S.view !== "party" && !S.session) toast(`${sender.name}: ${String(m.text).slice(0, 120)}`);
    if (S.view === "party") renderParty();
  } else if (m.t === "need" && party.you === party.host) {
    sendGame(from);
  } else if (m.t === "gfile" && from === party.host) {
    receiveChunk(m);
  } else if (m.t === "zinvite" && sender && typeof m.url === "string" && m.url.startsWith(`${S.info.zombies.origin}/`)) {
    const fresh = S.zombiesInvite?.url !== m.url;
    S.zombiesInvite = { url: m.url, from, name: sender.name };
    if (fresh) {
      systemChat(`${sender.name} is hosting Zombies Co-op.`);
      toast(`${sender.name} is hosting Zombies Co-op.`, { ms: 30000, action: { label: "Join", run: openZombies } });
    }
    render();
  } else if (m.t === "ainvite" && sender && typeof m.id === "string" && typeof m.rel === "string" && /^[\w./?=&%+~-]{1,300}$/.test(m.rel) && !m.rel.includes("..")) {
    const game = S.games.find((g) => g.id === m.id && g.window && !g.site);
    if (game) {
      const fresh = S.appInvites.get(m.id)?.rel !== m.rel;
      S.appInvites.set(m.id, { rel: m.rel, from, name: sender.name });
      if (fresh) {
        systemChat(`${sender.name} is hosting ${game.name}.`);
        toast(`${sender.name} is hosting ${game.name}.`, { ms: 30000, action: { label: "Join", run: () => openApp(game) } });
      }
      render();
    }
  } else if (m.t === "ninvite" && sender && typeof m.id === "string") {
    const game = S.games.find((g) => g.id === m.id && g.native);
    if (game) {
      const fresh = S.appInvites.get(m.id)?.from !== from;
      S.appInvites.set(m.id, { rel: "", from, name: sender.name, info: typeof m.info === "string" ? m.info.replace(/[^\w ,/-]/g, "").slice(0, 40) : "" });
      if (fresh) {
        systemChat(`${sender.name} is hosting ${game.name}.`);
        toast(`${sender.name} is hosting ${game.name}.`, { ms: 30000, action: { label: game.native.installed ? "Join" : "Install", run: () => openApp(game) } });
      }
      render();
    }
  } else if ((m.t === "aclose" || m.t === "nclose") && typeof m.id === "string" && S.appInvites.get(m.id)?.from === from) {
    S.appInvites.delete(m.id);
    render();
  } else if (m.t === "zclose" && S.zombiesInvite?.from === from) {
    S.zombiesInvite = null;
    render();
  }
}

async function sendGame(to) {
  const party = S.party;
  const desc = party.room.game;
  if (!desc?.custom || party.sending.has(to)) return;
  party.sending.add(to);
  try {
    let pack = party.packs.get(desc.folder);
    if (!pack || pack.hash !== desc.hash) {
      pack = await hub.games.pack({ folder: desc.folder, source: desc.src });
      party.packs.set(desc.folder, pack);
    }
    if (pack.hash !== desc.hash) {
      const fresh = S.games.find((g) => g.source === "mine" && g.folder === desc.folder);
      setRoom({ game: { ...desc, hash: pack.hash, name: fresh?.name ?? desc.name } });
      return;
    }
    const n = Math.ceil(pack.bundle.length / CHUNK);
    for (let i = 0; i < n; i += 1) {
      if (S.party !== party || !party.players.has(to)) return;
      while (party.client.buffered > 1500000) await wait(30);
      party.client.send(String(to), "H" + JSON.stringify({ t: "gfile", id: desc.id, hash: pack.hash, i, n, d: pack.bundle.slice(i * CHUNK, (i + 1) * CHUNK) }));
      await wait(12);
    }
  } catch (error) {
    toast(cleanError(error), { bad: true });
  } finally {
    party.sending.delete(to);
  }
}

async function receiveChunk(m) {
  const party = S.party;
  const desc = party.room.game;
  if (!desc?.custom || m.hash !== desc.hash) return;
  if (!party.incoming || party.incoming.hash !== m.hash) party.incoming = { hash: m.hash, parts: [], got: 0, n: m.n };
  const incoming = party.incoming;
  if (incoming.parts[m.i] === undefined) {
    incoming.parts[m.i] = m.d;
    incoming.got += 1;
  }
  if (incoming.got < incoming.n) return render();
  party.incoming = null;
  try {
    await hub.games.install({ id: desc.id, hash: desc.hash, bundle: incoming.parts.join(""), from: party.players.get(party.host)?.name });
    await refreshGames();
    syncGame();
  } catch (error) {
    toast(`Could not save the game: ${cleanError(error)}`, { bad: true });
  }
}

async function syncGame() {
  const party = S.party;
  if (!party) return;
  const desc = party.room.game;
  const isHost = party.you === party.host;
  if (desc?.custom && !isHost) {
    const me = party.players.get(party.you);
    if (await hub.games.has({ id: desc.id, hash: desc.hash })) {
      if (!localGame(desc)) await refreshGames();
      if (me?.meta?.has !== desc.hash) party.client.control({ t: "meta", meta: { has: desc.hash } });
    } else if (!party.incoming || party.incoming.hash !== desc.hash) {
      party.incoming = { hash: desc.hash, parts: [], got: 0, n: 1 };
      party.client.send("h", "H" + JSON.stringify({ t: "need", hash: desc.hash }));
    }
  }
  if (S.party !== party) return;
  const game = localGame(desc);
  if (party.room.state === "playing" && desc) {
    if (!game) return showWait(`<b>${esc(desc.name)}</b>Getting the game from the host…`);
    if (!S.session || S.session.mode !== "party" || S.session.run !== party.room.run || S.session.game.url !== game.url) openSession(game, "party", party.room.run);
  } else if (S.session?.mode === "party") {
    closeSession();
    show("party");
  } else hideWait();
  render();
}

function showWait(html) {
  if (S.session) return;
  $("#gameLayer").hidden = false;
  $("#gameWait").hidden = false;
  $("#gameWait").innerHTML = `<div>${html}<div class="bar"><i style="width:${S.party?.incoming ? Math.round((S.party.incoming.got / Math.max(1, S.party.incoming.n)) * 100) : 5}%"></i></div></div>`;
  $("#gameFrame").src = "about:blank";
}
function hideWait() {
  if (S.session) return;
  $("#gameWait").hidden = true;
  $("#gameLayer").hidden = true;
}

function sessionPlayers() {
  const party = S.party;
  if (!party || S.session?.mode !== "party") return { me: 1, host: 1, players: [{ id: 1, name: S.settings.name || "Player", color: COLORS[S.settings.color] ?? COLORS[0] }] };
  const colors = seatColors();
  return {
    me: party.you,
    host: party.host,
    players: [...party.players.values()].sort((a, b) => a.seat - b.seat).map((p) => ({ id: p.seat, name: p.name, color: colors.get(p.seat) })),
  };
}

function pushPlayers() {
  const session = S.session;
  if (session?.ready && session.mode === "party") session.post({ solo: 1, t: "players", ...sessionPlayers() });
}

function openSession(game, mode, run = 0) {
  document.body.classList.add("playing");
  trackStart(game.id);
  const frame = $("#gameFrame");
  S.session = {
    game,
    mode,
    run,
    ready: false,
    queue: [],
    post: (message) => frame.contentWindow?.postMessage(message, "*"),
  };
  $("#gameWait").hidden = true;
  $("#gameMenu").hidden = true;
  $("#gameLayer").hidden = false;
  frame.src = `${game.url}?t=${Date.now()}`;
  frame.focus();
  renderGameBar();
}

function closeSession() {
  document.body.classList.remove("playing");
  if (S.session) trackEnd(S.session.game.id);
  S.session = null;
  $("#gameFrame").src = "about:blank";
  $("#gameLayer").hidden = true;
  $("#gameMenu").hidden = true;
  $("#gameWait").hidden = true;
}

window.addEventListener("message", (event) => {
  const frame = $("#gameFrame");
  const session = S.session;
  const m = event.data;
  if (!session || event.source !== frame.contentWindow || !m || m.solo !== 1) return;
  if (m.t === "ready") {
    session.ready = true;
    session.post({ solo: 1, t: "init", ...sessionPlayers(), game: { id: session.game.id, name: session.game.name }, offline: session.mode !== "party" });
    for (const queued of session.queue.splice(0)) session.post(queued);
    frame.focus();
  } else if (m.t === "send") {
    if (session.mode !== "party" || !S.party || typeof m.d !== "string") return;
    if (m.to === "*" || m.to === "h" || /^[1-8]$/.test(m.to)) S.party.client.send(m.to, "G" + m.d);
  } else if (m.t === "menu") {
    toggleMenu();
  } else if (m.t === "exit") {
    exitGame();
  }
});

function toggleMenu(force) {
  const menu = $("#gameMenu");
  const open = force ?? menu.hidden;
  menu.hidden = !open;
  if (!open) return $("#gameFrame").focus();
  const party = S.session?.mode === "party" ? S.party : null;
  const isHost = party && party.you === party.host;
  $("#menuTitle").textContent = S.session?.game.name ?? "Menu";
  $("#menuSub").textContent = party ? (isHost ? "You are the host. Ending the game takes everyone back to the lobby." : "The game keeps running for everyone else.") : "Playing on your own.";
  $("#menuLobby").textContent = party ? (isHost ? "End game, back to lobby" : "Back to lobby (just me)") : "Quit game";
  $("#menuLeave").hidden = !party;
}

function exitGame() {
  const session = S.session;
  if (!session) return;
  if (session.mode === "party" && S.party && S.party.you === S.party.host) return setRoom({ state: "lobby" });
  closeSession();
  show(session.mode === "party" ? "party" : S.view);
}

function startGame() {
  const party = S.party;
  if (!party || party.you !== party.host || !party.room.game || missingPlayers().length) return;
  setRoom({ state: "playing", run: (party.room.run || 0) + 1 });
}

function maybeAutoStart() {
  const party = S.party;
  if (!S.autoStart || !party || party.you !== party.host || party.room.state !== "lobby") return;
  if (party.players.size >= 2 && party.room.game && !missingPlayers().length) {
    S.autoStart = false;
    startGame();
  }
}

function findGame(key) {
  const cut = key.indexOf(":");
  return S.games.find((g) => g.source === key.slice(0, cut) && g.folder === key.slice(cut + 1));
}

function play(game) {
  if (!game) return;
  if (game.web) return void openZombies();
  if (game.window || game.native) return void openApp(game);
  const party = S.party;
  if (party) {
    if (party.you !== party.host) return toast("Only the host picks the game. Ask them, or leave the party to play alone.");
    if (game.source === "shared") return toast("That one belongs to a friend. Ask them to host it.");
    if (party.players.size < game.min) {
      setRoom({ game: descOf(game), state: "lobby" });
      show("party");
      return toast(`${game.name} needs at least ${game.min} players.`);
    }
    setRoom({ game: descOf(game), state: "lobby" });
    if (missingPlayers().length) return show("party");
    return startGame();
  }
  openSession(game, "solo");
  if (game.min > 1) toast(`${game.name} is made for ${game.min}+ players. Start a party to play it properly.`, { action: { label: "Party", run: () => (closeSession(), show("party")) } });
}

async function testTwo(game) {
  if (S.party) leaveParty(true);
  const party = await createParty(true);
  if (!party) return;
  setRoom({ game: descOf(game), state: "lobby" });
  S.autoStart = true;
  await hub.spawnTester(`${party.code}@127.0.0.1:${S.info.lan.port}`);
  show("party");
  toast("Opening a second window. The game starts when it has joined.");
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-act]");
  if (!target) return;
  const act = target.dataset.act;
  const keyEl = target.closest("[data-key]");
  const game = keyEl ? findGame(keyEl.dataset.key) : null;
  try {
    if (act === "play") play(game);
    else if (act === "zjoin") askZombiesLink();
    else if (act === "filter") {
      S.filter = target.dataset.filter;
      renderGames();
    } else if (act === "nmore") manageNative(game);
    else if (act === "webplay") openApp(game, true);
    else if (act === "nupdate") askNativeInstall(game);
    else if (act === "ncancel") hub.native.cancel({ id: target.dataset.id });
    else if (act === "zinstall") askZombiesInstall();
    else if (act === "settings") openSettings();
    else if (act === "profile-export") hub.profile.export().then((done) => done && toast("Profile backed up. Keep that file somewhere safe: it is your identity here.")).catch((error) => toast(cleanError(error), { bad: true }));
    else if (act === "profile-import") hub.profile.import().then((done) => done && location.reload()).catch((error) => toast(cleanError(error), { bad: true }));
    else if (act === "copycode") {
      await hub.copy(target.dataset.text);
      toast("Friend code copied.");
    } else if (act === "addfriend") {
      const code = $("#addFriend").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (code.length !== 8) return toast("A friend code is 8 letters and numbers.", { bad: true });
      social.send({ t: "add", code });
      $("#addFriend").value = "";
    } else if (act === "accept") social.send({ t: "accept", code: target.dataset.code });
    else if (act === "decline") {
      social.send({ t: "decline", code: target.dataset.code });
      social.requests = social.requests.filter((r) => r.code !== target.dataset.code);
      renderFriends();
      updateUnread();
    } else if (act === "invitefriend") inviteFriend(target.dataset.code);
    else if (act === "chatwith") openChat(target.dataset.code);
    else if (act === "unfriend") social.send({ t: "remove", code: target.dataset.code });
    else if (act === "senddm") sendDm();
    else if (act === "joininvite") joinParty(target.dataset.text);
    else if (act === "zparty") openZombies();
    else if (act === "aparty") {
      const game = S.games.find((g) => g.id === target.dataset.id && (g.window || g.native));
      if (game) openApp(game);
    }
    else if (act === "uncap") {
      S.settings = await hub.settings.set({ zombiesUncapped: S.settings.zombiesUncapped === false });
      openSettings();
    }
    else if (act === "create") {
      if (await createParty()) show("party");
    } else if (act === "join") joinParty($("#joinInput").value);
    else if (act === "leave") leaveParty();
    else if (act === "copy") {
      await hub.copy(target.dataset.text);
      toast("Invite copied. Paste it to your friends.");
    } else if (act === "pick") setRoom({ game: descOf(game), state: "lobby" });
    else if (act === "start") startGame();
    else if (act === "end") setRoom({ state: "lobby" });
    else if (act === "rejoin") syncGame();
    else if (act === "kick") S.party?.client.control({ t: "kick", seat: Number(target.dataset.seat) });
    else if (act === "chat") sendChat();
    else if (act === "settings") openSettings();
    else if (act === "lan") await toggleLan();
    else if (act === "tpl") {
      S.template = target.dataset.id;
      renderCreate();
    } else if (act === "newgame") {
      const name = $("#newName").value.trim();
      const id = await hub.games.create({ name, template: S.template });
      $("#newName").value = "";
      await refreshGames();
      toast(`${name} created. Press Play, or Open folder to start changing it.`);
      hub.games.open(id);
    } else if (act === "folder") hub.games.open(game.folder);
    else if (act === "export") {
      if (await hub.games.export(game.folder)) toast("Exported. Friends can add it with Import .sologame.");
    } else if (act === "test2") testTwo(game);
    else if (act === "remove") {
      await hub.games.remove({ source: target.dataset.source, folder: target.dataset.folder });
      await refreshGames();
      toast(target.dataset.source === "mine" ? "Moved to the Recycle Bin." : "Removed.");
    } else if (act === "resume") toggleMenu(false);
    else if (act === "fullscreen") hub.fullscreen();
    else if (act === "lobby") {
      toggleMenu(false);
      exitGame();
    }
  } catch (error) {
    toast(cleanError(error), { bad: true });
  }
});

function sendChat() {
  const input = $("#chatInput");
  const text = input?.value.trim();
  if (!text || !S.party) return;
  input.value = "";
  S.party.client.send("*", "H" + JSON.stringify({ t: "chat", text }));
  S.chat.push({ name: S.settings.name, color: seatColors().get(S.party.you), text });
  renderParty();
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.id === "chatInput") sendChat();
  if (event.key === "Enter" && event.target.id === "dmInput") sendDm();
  if (event.key === "Enter" && event.target.id === "addFriend") $('[data-act="addfriend"]').click();
  if (event.key === "Enter" && event.target.id === "joinInput") joinParty(event.target.value);
  if (event.key === "Enter" && event.target.id === "newName") $('[data-act="newgame"]').click();
  if (event.key === "Escape") {
    if (!$("#modal").hidden && S.settings.name) closeModal();
    else if (S.session) toggleMenu();
  }
});

$("#dock").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button) show(button.dataset.view);
});
$("#madeIcons").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button) play(findGame(button.dataset.key));
});
$("#btnParty").onclick = () => show("party");
$("#homePill").onclick = () => show(S.party ? "party" : "games");
$("#btnSettings").onclick = openSettings;
$("#btnRefresh").onclick = $("#gamesRefresh").onclick = async () => {
  await hub.sync();
  S.info = await hub.info();
  await refreshGames();
  refreshRelay();
  toast("Games refreshed.");
};
$("#gameMenuBtn").onclick = () => toggleMenu();
$("#modal").addEventListener("mousedown", (event) => {
  if (event.target.id === "modal" && S.settings.name) closeModal();
});
$("#createImport").onclick = async () => {
  try {
    const id = await hub.games.import();
    if (!id) return;
    await refreshGames();
    toast("Game imported into My games.");
  } catch (error) {
    toast(cleanError(error), { bad: true });
  }
};

function offerUpdate(told) {
  const [version, how] = String(told).split("|");
  if (how === "download") return toast(`Solo Hub ${version} is out. Download it, then drag it into Applications over the old one.`, { ms: 600000, action: { label: "Download", run: () => hub.update.install() } });
  toast(`Solo Hub ${version} is ready.`, { ms: 600000, action: { label: "Restart to update", run: () => hub.update.install() } });
}
hub.update.onReady(offerUpdate);

hub.games.onChanged(async () => {
  const session = S.session;
  const known = new Set(S.games.map((g) => g.id));
  S.info = await hub.info();
  await refreshGames();
  refreshRelay();
  for (const g of S.games) if (g.source === "online" && g.isNew && !known.has(g.id)) toast(`New game: ${g.name}`, { ms: 9000, action: { label: "See it", run: () => show("games") } });
  if (!session || session.game.source !== "mine") return;
  const fresh = S.games.find((g) => g.source === "mine" && g.folder === session.game.folder);
  if (!fresh) return;
  if (session.mode === "solo") openSession(fresh, "solo");
  else if (S.party && S.party.you === S.party.host && fresh.hash !== S.party.room.game?.hash) {
    S.party.packs.delete(fresh.folder);
    setRoom({ game: descOf(fresh), state: "lobby" });
    toast("Game files changed. Back in the lobby with the new version.");
  }
});

// Leaderboards for games in their own windows: the game's times go to the relay under this account, and a
// board comes back with everyone's.
hub.apps.onScore(({ board, value, detail }) => social.score(board, value, detail));
hub.apps.onBoard(async ({ ask, board }) => hub.apps.board({ ask, result: await social.board(board) }));

hub.apps.onInviteFriend(({ id, code, rel }) => {
  const game = S.games.find((g) => g.id === id && g.window);
  const friend = social.friends.get(code);
  if (!game || !friend) return;
  social.inviteApp(code, id, rel, game.name);
});

hub.apps.onInvite(({ id, rel }) => {
  const game = S.games.find((g) => g.id === id && g.window);
  if (!S.party || !game) return;
  if (S.appInvites.get(id)?.rel === rel) return;
  const mine = S.appInvites.get(id);
  if (mine && mine.from !== S.party.you) return;
  S.appInvites.set(id, { rel, from: S.party.you, name: S.settings.name });
  S.party.client.send("*", "H" + JSON.stringify({ t: "ainvite", id, rel }));
  systemChat(`Your party got a join button for your ${game.name} game.`);
  toast(`Your party got a join button for your ${game.name} game.`);
  render();
});

hub.tunnel.onOut(({ to, d }) => S.party?.client.send(String(to), "U" + d));

hub.native.onProgress(async (m) => {
  const game = S.games.find((g) => g.id === m.id);
  if (!game?.native) return;
  if (m.finished) {
    if (m.error && m.error !== "cancelled") toast(m.error, { bad: true, ms: 9000 });
    else if (!m.error) toast(`${game.name} is installed.`, { action: { label: "Play", run: () => openApp(S.games.find((g) => g.id === m.id)) } });
    return void refreshGames();
  }
  game.native.job = { phase: m.phase, done: m.done, total: m.total };
  const note = document.querySelector(`.card[data-key="${game.source}:${game.folder}"] .note`);
  if (note) note.textContent = nativeNote(game);
  else render();
});

hub.native.onHosting(({ id, up, info }) => {
  const game = S.games.find((g) => g.id === id);
  if (!S.party || !game) return;
  const had = S.appInvites.get(id);
  const mine = had?.from === S.party.you;
  const text = info?.map ? `on ${info.map}, ${info.players} of ${info.max} in` : "";
  if (up && (!mine || had.info !== text)) {
    S.appInvites.set(id, { rel: "", from: S.party.you, name: S.settings.name, info: text });
    S.party.client.send("*", "H" + JSON.stringify({ t: "ninvite", id, info: text }));
    if (!mine) {
      systemChat(`Your party got a join button for your ${game.name} game.`);
      toast(`Your party got a join button for your ${game.name} game.`);
    }
  } else if (!up && mine) {
    S.appInvites.delete(id);
    S.party.client.send("*", "H" + JSON.stringify({ t: "nclose", id }));
  }
  render();
});

hub.native.onClosed((id) => {
  S.appsOpen.delete(id);
  trackEnd(id);
  if (!S.appsOpen.size && !S.zRunning) document.body.classList.remove("away");
  if (S.party && S.appInvites.get(id)?.from === S.party.you) {
    S.party.client.send("*", "H" + JSON.stringify({ t: "nclose", id }));
    S.appInvites.delete(id);
  }
  refreshGames();
});

hub.apps.onNotice((text) => toast(String(text), { ms: 12000, bad: true }));

hub.apps.onClosed((id) => {
  S.appsOpen.delete(id);
  trackEnd(id);
  if (!S.appsOpen.size && !S.zRunning) document.body.classList.remove("away");
  if (S.party && S.appInvites.get(id)?.from === S.party.you) {
    S.party.client.send("*", "H" + JSON.stringify({ t: "aclose", id }));
    S.appInvites.delete(id);
  }
  render();
});

hub.zombies.onInvite((url) => {
  if (!S.party) return;
  S.zombiesInvite = { url, from: S.party.you, name: S.settings.name };
  S.party.client.send("*", "H" + JSON.stringify({ t: "zinvite", url }));
  systemChat("Your party got a join button for your zombies game.");
  toast("Your party got a join button for your zombies game.");
  render();
});

hub.zombies.onClosed(() => {
  S.zRunning = false;
  trackEnd("zombies");
  document.body.classList.remove("away");
  if (S.zInstall && !S.zInstall.finished) S.zInstall = null;
  if (S.party && S.zombiesInvite?.from === S.party.you) {
    S.party.client.send("*", "H" + JSON.stringify({ t: "zclose" }));
    S.zombiesInvite = null;
  }
  render();
});

hub.zombies.onInstall(async (m) => {
  S.zInstall = m;
  if (m.finished) {
    S.info = await hub.info();
    if (m.complete) toast(`All ${m.done.length} zombies maps are installed.`, { ms: 12000 });
    else if (m.failed?.length) toast(`Zombies install stopped. Not finished: ${m.failed.join(", ")}`, { bad: true, ms: 15000 });
  }
  if (S.view === "games") renderGames();
});

addEventListener("blur", () => document.body.classList.add("idle"));
addEventListener("focus", () => document.body.classList.remove("idle"));

setInterval(() => {
  const party = S.party;
  if (!party || party.status !== "open") return;
  const rtt = party.client.rtt;
  if (rtt != null && (party.lastPing == null || Math.abs(rtt - party.lastPing) >= 15)) {
    party.lastPing = rtt;
    party.client.control({ t: "meta", meta: { ping: rtt } });
  }
  if (S.view === "party" && !S.session) renderParty();
  renderGameBar();
}, 10000);

const NOTES = {
  "1.0.14": [
    "On a Mac, Solo Hub now updates itself: when a new version is ready, press Restart to update. No download, no dragging into Applications.",
  ],
  "1.0.13": [
    "Leaderboards: Runaway has a Leaderboard page with the best time of every Solo Hub account, for the whole run and for each place.",
    "Your times go up under your name by themselves when you finish a run.",
  ],
  "1.0.12": [
    "Invite friends from inside Dead Ink: your friends list is on its Multiplayer page, each with an Invite button.",
    "An invite to a game pops up here with a Join button, and inside the game if you already have it open.",
  ],
  "1.0.11": [
    "New Profile tab: your name, your own code that never changes, and a rank you earn by playing.",
    "Level up as you play: 10 XP a minute, more for starting games and trying new ones. Friends see your level.",
    "Back up your profile to move it to another computer with the same code, friends and rank.",
  ],
  "1.0.10": [
    "Zombies 2.0 now installs as a full game on Apple silicon Macs too, not only on Windows.",
    "Dead Ink has leaning (X / C), weapon inspect (B), a live 3D Armory and working attachments.",
  ],
  "1.0.9": ["Solo Hub now runs on Mac too. Party games, Dead Ink, Der Koloss, Hypersomnia and the web version of Zombies 2.0 all work there.", "The relay can now run as an always-on service on a Windows server."],
  "1.0.8": [
    "Zombies 2.0 now installs as a full Windows game from its card. The web version is still one click away.",
    "Experimental party co-op for Zombies 2.0: start it while in a party, load a map, and your friends get a Join button.",
    "New party game: Sumo Ring. Shove everyone off a shrinking ring.",
  ],
  "1.0.7": [
    "New party game: Quick Draw. One of you draws a secret word, everyone else races to guess it.",
    "Zombies 2.0 (Nazi Zombies: Portable) joins the list and opens in its own window.",
    "All Games has a search box, filters, and a Jump back in row with your play time.",
    "Solo Hub can now install full Windows games. The first ones arrive in a later update.",
  ],
};

function showNotes() {
  const version = S.info.version;
  if (S.settings.seenVersion === version) return;
  const fresh = !S.settings.name;
  hub.settings.set({ seenVersion: version }).then((settings) => (S.settings = settings));
  if (fresh || !NOTES[version]) return;
  modal(`<h3>New in Solo Hub ${esc(version)}</h3><ul class="notes">${NOTES[version].map((line) => `<li>${esc(line)}</li>`).join("")}</ul><div class="modal-foot"><button class="btn primary" id="notesOk">Nice</button></div>`);
  $("#notesOk").onclick = closeModal;
}

$("#gameSearch").addEventListener("input", (event) => {
  S.search = event.target.value;
  renderGames();
});

async function boot() {
  for (const el of document.querySelectorAll("[data-icon]")) el.outerHTML = icons[el.dataset.icon];
  $("#btnRefresh").innerHTML = icons.refresh;
  $("#brandLogo").innerHTML = logo();
  $("#heroLogo").innerHTML = logo();
  $("#gameBarLogo").innerHTML = logo();
  $("#mascot").innerHTML = mascot();
  [S.info, S.settings, S.stats] = await Promise.all([hub.info(), hub.settings.get(), hub.stats.get()]);
  await refreshGames();
  show("home");
  refreshRelay();
  if (S.info.update) offerUpdate(S.info.update);
  if (S.info.join) joinParty(S.info.join);
  else if (!S.settings.name) askName();
  if (!S.info.join) showNotes();
}
boot();
