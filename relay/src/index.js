import { DurableObject } from "cloudflare:workers";
import { RoomCore, CODE_PATTERN } from "./room-core.js";
import bo1 from "./bo1/index.js";

export { RoomRelay, UsageCounter } from "./bo1/index.js";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });

export class SoloRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.data = null;
    this.wrappers = new Map();
    ctx.blockConcurrencyWhile(async () => {
      this.data = (await ctx.storage.get("data")) ?? null;
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    this.core = new RoomCore({
      peers: () => this.peers(),
      getData: () => this.data,
      setData: (value) => {
        this.data = value;
        if (value === null) ctx.storage.delete("data");
        else ctx.storage.put("data", value);
      },
    });
  }

  peer(ws) {
    let peer = this.wrappers.get(ws);
    if (!peer) {
      peer = {
        ws,
        att: ws.deserializeAttachment() ?? null,
        setAtt(value) {
          this.att = value;
          ws.serializeAttachment(value);
        },
        send(text) {
          try {
            ws.send(text);
          } catch {}
        },
        close(code, reason) {
          try {
            ws.close(code, reason);
          } catch {}
        },
      };
      this.wrappers.set(ws, peer);
    }
    return peer;
  }

  peers() {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws.readyState === 1)
      .map((ws) => this.peer(ws));
  }

  async fetch(request) {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ error: "websocket_upgrade_required" }, 426);
    const url = new URL(request.url);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    this.core.connect(this.peer(server), Object.fromEntries(url.searchParams));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    if (typeof message === "string") this.core.message(this.peer(ws), message);
  }

  webSocketClose(ws, code, reason) {
    this.core.disconnect(this.peer(ws));
    this.wrappers.delete(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {}
  }

  webSocketError(ws) {
    this.core.disconnect(this.peer(ws));
    this.wrappers.delete(ws);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, solo: 1, zombies: true, protocol: 3 });
    if (url.pathname.startsWith("/hub/")) {
      const match = url.pathname.match(/^\/hub\/room\/([A-Z0-9]+)$/);
      if (!match || !CODE_PATTERN.test(match[1])) return json({ error: "not_found" }, 404);
      const stub = env.SOLO_ROOM.get(env.SOLO_ROOM.idFromName("hub:" + match[1]));
      return stub.fetch(request);
    }
    return bo1.fetch(request, env, ctx);
  },
};
