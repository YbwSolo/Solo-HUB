(() => {
  const { ipcRenderer } = require("electron");
  let config = {};
  try {
    config = ipcRenderer.sendSync("zombies:config") || {};
  } catch {}
  try {
    if (config.name && !localStorage.getItem("bo1coop.name")) localStorage.setItem("bo1coop.name", config.name);
    if (config.relay) {
      localStorage.setItem("bo1coop.relay", config.relay);
      localStorage.setItem("bo1coop.soloRelay", "1");
    } else if (localStorage.getItem("bo1coop.soloRelay")) {
      localStorage.removeItem("bo1coop.relay");
      localStorage.removeItem("bo1coop.soloRelay");
    }
  } catch {}

  function runCoop() {
    const require = undefined, process = undefined, Buffer = undefined, global = undefined, module = undefined, exports = undefined;
    const ipcRenderer = undefined, config = undefined, setImmediate = undefined, clearImmediate = undefined;
    /*__COOP__*/
  }

  function boot() {
    if (config.css) {
      const style = document.createElement("style");
      style.id = "solo-art";
      style.textContent = config.css;
      document.documentElement.append(style);
    }
    try {
      runCoop();
    } catch (error) {
      console.error("[Solo Hub] zombies add-on failed", error);
    }
    let last = "";
    setInterval(() => {
      const s = window.__bo1Coop;
      if (!s || s.mode !== "host" || !s.room) return;
      const relay = s.relay && s.relay !== config.defaultRelay ? `&relay=${encodeURIComponent(s.relay)}` : "";
      const link = `${location.origin}/bsz#coop=join&coopRoom=${s.room}${relay}`;
      if (link === last) return;
      last = link;
      ipcRenderer.send("zombies:invite", link);
    }, 1500);
  }

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "F11") return;
      event.preventDefault();
      ipcRenderer.send("zombies:fullscreen");
    },
    true,
  );

  if (document.documentElement) boot();
  else {
    const observer = new MutationObserver(() => {
      if (!document.documentElement) return;
      observer.disconnect();
      boot();
    });
    observer.observe(document, { childList: true });
  }
})();
