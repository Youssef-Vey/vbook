/**
 * VBook custom server — Next.js + Socket.IO realtime.
 *
 * WHY A CUSTOM SERVER: Next.js (and Vercel serverless in particular)
 * cannot hold the long-lived WebSocket connections Socket.IO needs, so
 * realtime runs here: this process serves the Next.js app AND the
 * Socket.IO server on the same port. When the app runs under plain
 * `next dev` / `next start` / Vercel, there is no socket server — the API
 * routes still work (their emit helpers no-op) and the messages page
 * falls back to polling every 5 seconds.
 *
 * RUN IT (do NOT add this to package.json — scripts are frozen this phase):
 *
 *   npx tsx socket-server.ts
 *
 * Then open http://localhost:3000 as usual. Set PORT to change the port.
 * `tsx` is already a devDependency; no new package is needed.
 *
 * Auth: sockets authenticate with the NextAuth database session — see
 * `getUserIdFromHandshake` in src/lib/socket.ts (session token from
 * `handshake.auth.token` or the `authjs.session-token` cookie).
 */

import { createServer } from "node:http";
import next from "next";
import { initSocket } from "./src/lib/socket";

const port = Number(process.env.PORT ?? 3000);
const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME ?? "localhost";

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

void app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    void handle(req, res);
  });

  initSocket(httpServer);

  httpServer.listen(port, hostname, () => {
    // eslint-disable-next-line no-console
    console.log(
      `VBook ready on http://${hostname}:${port} (Next.js + Socket.IO)`
    );
  });
});
