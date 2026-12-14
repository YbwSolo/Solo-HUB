const { ipcRenderer } = require("electron");

(() => {
  let config = {};
  try {
    config = ipcRenderer.sendSync("app:config") || {};
  } catch {}
  if (config.coop) window.__SOLO_COOP_URL = config.coop;
  try {
    if (config.nameKey && config.name && localStorage.getItem("solo.name:" + config.nameKey) !== config.name) {
      localStorage.setItem(config.nameKey, config.name);
      localStorage.setItem("solo.name:" + config.nameKey, config.name);
    }
  } catch {}
  // The player's Solo Hub friends, inside the game: who they are, a way to invite one to this game, and the
  // invites that come in. The hub window does the talking; this only passes it on (see CLAUDE.md, __SOLO_HUB).
  const heard = { invite: [], friends: [] };
  const tell = (list, payload) => {
    for (const fn of list) {
      try {
        fn(payload);
      } catch {}
    }
  };
  ipcRenderer.on("app:invited", (event, payload) => tell(heard.invite, payload));
  ipcRenderer.on("app:friends", (event, payload) => tell(heard.friends, payload));
  window.__SOLO_HUB = {
    version: 2,
    // Leaderboards (hubs from 1.0.13): boards are "<this game's id>:<what>", a score is a time in seconds.
    score: (board, value, detail) => ipcRenderer.invoke("app:score", { board: String(board), value: Number(value), detail: String(detail ?? "") }),
    board: (board) => ipcRenderer.invoke("app:board", { board: String(board) }),
    friends: () => ipcRenderer.invoke("app:friends"),
    invite: (code, rel) => ipcRenderer.invoke("app:invite-friend", { code: String(code), rel: String(rel) }),
    onInvite: (fn) => void (typeof fn === "function" && heard.invite.push(fn)),
    onFriends: (fn) => void (typeof fn === "function" && heard.friends.push(fn)),
  };
  const invite = config.invite || {};
  let pattern = null;
  try {
    pattern = invite.pattern ? new RegExp(invite.pattern) : null;
  } catch {}
  let last = "";

  function offer(text) {
    const value = String(text || "").trim();
    if (!value || value.length > 600) return;
    let rel = "";
    if (invite.param) {
      try {
        const url = new URL(value);
        if (url.origin === location.origin && url.searchParams.get(invite.param)) rel = (url.pathname + url.search).replace(/^\//, "");
      } catch {}
    }
    if (!rel && pattern && invite.open) {
      const match = value.match(pattern);
      if (match && match[1]) rel = invite.open.replace("$1", encodeURIComponent(match[1]));
    }
    if (!rel || rel === last) return;
    last = rel;
    ipcRenderer.send("app:invite", rel);
  }

  window.addEventListener("DOMContentLoaded", () => {
    try {
      const write = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = (text) => {
        offer(text);
        return write(text);
      };
    } catch {}
    setInterval(() => {
      for (const input of document.querySelectorAll("input, textarea")) offer(input.value);
    }, 1500);
  });
})();
