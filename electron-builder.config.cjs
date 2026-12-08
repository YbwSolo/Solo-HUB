const onWindows = process.platform === "win32";

module.exports = {
  appId: "com.solodesigns.solohub",
  productName: "Solo Hub",
  directories: { output: "dist" },
  asar: false,
  files: ["main/**", "app/**", "games/**", "templates/**", "relay/src/room-core.js", "addons/**", "build/icon.png", "hub.config.json", "SOLO_SDK.md", "package.json"],
  electronLanguages: ["en-US", "en-GB"],
  win: {
    target: [{ target: "nsis", arch: ["x64"] }],
    icon: "build/icon.ico",
    signAndEditExecutable: onWindows,
    artifactName: "Solo-Hub-Setup-${version}.${ext}",
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: "Solo Hub",
    runAfterFinish: true,
    installerIcon: "build/icon.ico",
    uninstallerIcon: "build/icon.ico",
  },
  publish: [{ provider: "github", owner: "YbwSolo", repo: "Solo-HUB", releaseType: "release" }],
  afterPack: onWindows ? undefined : "./scripts/after-pack.cjs",
};
