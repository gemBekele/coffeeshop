import type { Server as HttpServer } from "node:http";
import { Server as SocketServer } from "socket.io";
import { verifyAccessToken } from "../lib/tokens.js";

let io: SocketServer | null = null;

export function initRealtime(httpServer: HttpServer, corsOrigin: string): SocketServer {
  io = new SocketServer(httpServer, {
    cors: { origin: corsOrigin, credentials: true },
    // Mobile networks are lossy; give clients more time before declaring a
    // ping timeout (default 20s caused frequent reconnects and missed events).
    pingInterval: 25_000,
    pingTimeout: 60_000,
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error("unauthorized"));
    try {
      const payload = verifyAccessToken(token);
      socket.data.shopId = payload.shopId;
      socket.data.staffId = payload.sub;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const shopId = socket.data.shopId as string;
    socket.join(`shop:${shopId}`);
    console.log(
      `[socket] connected shop=${shopId} staff=${socket.data.staffId} id=${socket.id}`,
    );
    socket.on("disconnect", (reason) => {
      console.log(`[socket] disconnected id=${socket.id} reason=${reason}`);
    });
  });

  return io;
}

export function emitToShop(
  shopId: string,
  event: string,
  payload: unknown,
): void {
  io?.to(`shop:${shopId}`).emit(event, payload);
}
