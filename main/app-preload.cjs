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
