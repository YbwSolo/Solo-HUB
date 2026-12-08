const { contextBridge, ipcRenderer } = require("electron");
const call = (channel) => (payload) => ipcRenderer.invoke(channel, payload);
const listen = (channel) => (fn) => ipcRenderer.on(channel, (event, payload) => fn(payload));
contextBridge.exposeInMainWorld("hub", {
  info: call("info"),
  settings: { get: call("settings:get"), set: call("settings:set") },
  games: {
    list: call("games:list"),
    create: call("games:create"),
    open: call("games:open"),
    remove: call("games:remove"),
    pack: call("games:pack"),
    has: call("games:has"),
    install: call("games:install"),
    export: call("games:export"),
    import: call("games:import"),
    onChanged: listen("games:changed"),
  },
  lan: { start: call("lan:start"), stop: call("lan:stop") },
  zombies: {
    open: call("zombies:open"),
    pickAddon: call("zombies:pickAddon"),
    resetAddon: call("zombies:resetAddon"),
    onInvite: listen("zombies:invite"),
    onInstall: listen("zombies:install"),
    onClosed: listen("zombies:closed"),
  },
  apps: { open: call("apps:open"), onInvite: listen("apps:invite"), onClosed: listen("apps:closed"), onNotice: listen("apps:notice") },
  sync: call("catalog:sync"),
  update: { install: call("update:install"), onReady: listen("update:ready") },
  copy: call("clipboard:write"),
  openExternal: call("open:external"),
  fullscreen: call("window:fullscreen"),
  spawnTester: call("tester:spawn"),
});
