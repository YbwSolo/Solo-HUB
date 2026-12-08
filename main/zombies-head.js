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

  function goOnline() {
    const s = window.__bo1Coop;
    if (!s || s.mode) return;
    const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";
    const code = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => alphabet[b & 31]).join("").match(/.{4}/g).join("-");
    const target = new URL(`${location.origin}/bsz#coop=host&coopRoom=${code}${s.relayParam || ""}`);
    location.assign(target.href);
    if (target.pathname === location.pathname && target.search === location.search) location.reload();
  }

  window.addEventListener(
    "click",
    (event) => {
      const button = event.target?.closest?.('#mode-choice [data-mode="multi"]');
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      goOnline();
    },
    true,
  );

  try {
    if (localStorage.getItem("bo1zm-mode") === "multi") localStorage.setItem("bo1zm-mode", "single");
  } catch {}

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
      let link = "";
      const s = window.__bo1Coop;
      if (s && s.mode === "host" && s.room) {
        const loopback = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])/.test(s.relay || "");
        const relay = !loopback && s.relay && s.relay !== config.defaultRelay ? `&relay=${encodeURIComponent(s.relay)}` : "";
        link = `${location.origin}/bsz#coop=join&coopRoom=${s.room}${relay}`;
      } else {
        for (const input of document.querySelectorAll("input")) {
          const value = String(input.value || "");
          if (value.startsWith(`${location.origin}/`) && /[?&]room=[A-Za-z0-9-]{4,}/.test(value)) link = value;
        }
      }
      if (!link || link === last) return;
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
