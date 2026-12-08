import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };

const PAGE = `<!doctype html><meta charset="utf-8"><title>Solo Hub bench</title>
<style>html,body{margin:0;height:100%;background:#000}#g{display:grid;height:100%;gap:2px}iframe{border:0;width:100%;height:100%}</style>
<div id="g"></div>
<script>
const q = new URLSearchParams(location.search);
const n = Math.max(1, Math.min(8, Number(q.get("n")) || 2));
const lag = Number(q.get("lag") ?? 40);
const colors = ["#3dff8a","#3ad6ff","#ffd23d","#ff5fa8","#ff8a3d","#a77bff","#ff4d4d","#e9f5ee"];
const players = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: "Player " + (i + 1), color: colors[i] }));
const grid = document.getElementById("g");
grid.style.gridTemplateColumns = "repeat(" + Math.ceil(Math.sqrt(n)) + ",1fr)";
const frames = players.map((p) => {
  const f = document.createElement("iframe");
  f.src = "/game/" + q.get("game") + "/index.html";
  grid.append(f);
  return f;
});
window.benchErrors = [];
addEventListener("message", (e) => {
  const i = frames.findIndex((f) => f.contentWindow === e.source);
  const m = e.data;
  if (i < 0 || !m || m.solo !== 1) return;
  if (m.t === "ready") frames[i].contentWindow.postMessage({ solo: 1, t: "init", me: i + 1, host: 1, players, game: { id: q.get("game"), name: q.get("game") }, offline: n === 1 }, "*");
  if (m.t === "send") {
    const targets = m.to === "*" ? frames.filter((_, j) => j !== i) : m.to === "h" ? (i === 0 ? [] : [frames[0]]) : [frames[Number(m.to) - 1]].filter((f, j) => f && Number(m.to) - 1 !== i);
    setTimeout(() => { for (const f of targets) f.contentWindow.postMessage({ solo: 1, t: "msg", from: i + 1, d: m.d }, "*"); }, lag);
  }
});
</script>`;

export function startBench(port = 7900) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let file = null;
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204);
      return res.end();
    }
    if (url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(PAGE);
    }
    if (url.pathname.startsWith("/__solo/")) file = path.join(root, "app", "sdk", url.pathname.slice(8));
    else if (url.pathname.startsWith("/game/")) {
      const [, , id, ...rest] = url.pathname.split("/");
      const base = [path.join(root, "games", id), path.join(root, "templates", id)].find((dir) => fs.existsSync(dir));
      if (base) file = path.join(base, rest.join("/") || "index.html");
    }
    if (!file || !fs.existsSync(file) || !path.normalize(file).startsWith(root)) {
      res.writeHead(404);
      return res.end("not found");
    }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 7900;
  await startBench(port);
  console.log(`Bench running. Open http://127.0.0.1:${port}/?game=blast-zone&n=3`);
}
