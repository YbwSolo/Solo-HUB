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
  mac: {
    // The dmg is for the first install; the zip is what the app fetches to update itself (main/mac-update.js).
    target: [{ target: "dmg", arch: ["universal"] }, { target: "zip", arch: ["universal"] }],
    icon: "build/icon.png",
    category: "public.app-category.games",
    // No Apple developer certificate: sign ad hoc so the app runs on Apple silicon. Gatekeeper still asks once.
    identity: "-",
    hardenedRuntime: false,
    gatekeeperAssess: false,
    artifactName: "Solo-Hub-${version}-mac.${ext}",
  },
  dmg: { sign: false, title: "Solo Hub ${version}" },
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
