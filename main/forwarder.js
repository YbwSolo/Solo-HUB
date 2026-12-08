import http from "node:http";
import WebSocket, { WebSocketServer } from "ws";

const passable = (code) => (code === 1000 || (code >= 3000 && code <= 4999) ? code : 1011);

export function startForwarder(upstream, origin) {
  const httpBase = upstream.replace(/^ws/, "http");
  const server = http.createServer(async (req, res) => {
    const cors = {
      "access-control-allow-origin": req.headers.origin || "*",
      "access-control-allow-private-network": "true",
      "access-control-allow-methods": "GET, OPTIONS",
      vary: "Origin",
      "content-type": "application/json",
    };
    if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
    try {
      const answer = await fetch(httpBase + req.url, { signal: AbortSignal.timeout(6000) });
      res.writeHead(answer.status, cors).end(await answer.text());
    } catch {
      res.writeHead(502, cors).end('{"error":"relay_unreachable"}');
    }
  });
  const wss = new WebSocketServer({ server, maxPayload: 1 << 20, perMessageDeflate: false });
  wss.on("connection", (client, req) => {
    const up = new WebSocket(upstream + req.url, { headers: { origin }, perMessageDeflate: false });
    const waiting = [];
    client.on("message", (data, binary) => {
      if (up.readyState === 1) up.send(data, { binary });
      else if (waiting.length < 512) waiting.push([data, binary]);
    });
    up.on("open", () => {
      for (const [data, binary] of waiting.splice(0)) up.send(data, { binary });
    });
    up.on("message", (data, binary) => {
      if (client.readyState === 1) client.send(data, { binary });
    });
    up.on("close", (code, reason) => {
      if (client.readyState <= 1) client.close(passable(code), reason);
    });
    up.on("error", () => {
      if (client.readyState <= 1) client.close(1011, "relay unreachable");
    });
    client.on("close", (code, reason) => {
      if (up.readyState === 0) up.terminate();
      else if (up.readyState === 1) up.close(passable(code), reason);
    });
    client.on("error", () => {});
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        close() {
          for (const socket of wss.clients) socket.terminate();
          server.close();
        },
      }),
    ),
  );
}
