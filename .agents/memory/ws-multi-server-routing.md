---
name: ws multi-server routing
description: How to correctly share one httpServer across multiple WebSocketServer instances without path conflicts.
---

# ws library: multiple WebSocketServer instances on one httpServer

**The rule:** Never use `{ server: httpServer, path: '/foo' }` for more than one `WebSocketServer`. The ws library calls `abortHandshake()` (destroys the socket) when a path does NOT match — so the first registered WSS destroys any socket destined for a different path before the correct WSS can handle it.

**Why:** ws v8 source — `handleUpgrade` checks path; mismatch + `options.server` set → `abortHandshake(socket, 400)` → socket gone.

**How to apply:** Use `noServer: true` for ALL WebSocket servers and add a single manual `upgrade` listener on httpServer that routes by exact pathname:

```ts
const wss    = new WebSocketServer({ noServer: true });
const micWss = new WebSocketServer({ noServer: true });
const camWss = new WebSocketServer({ noServer: true });

httpServer.on("upgrade", (req, socket, head) => {
  const pathname = (req.url ?? "").split("?")[0];
  const route = (target: typeof wss) =>
    target.handleUpgrade(req, socket, head, (ws) => target.emit("connection", ws, req));
  if (pathname === "/ws")     return route(wss);
  if (pathname === "/ws-mic") return route(micWss);
  if (pathname === "/ws-cam") return route(camWss);
  socket.destroy();
});
```

This is now the pattern used in `artifacts/api-server/src/bintunet-routes.ts`.
