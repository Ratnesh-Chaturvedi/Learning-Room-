import type { Socket } from "socket.io";
import { verifyAccessToken } from "../../utils/token.utils.ts";
import prisma from "../../config/db.ts";

/**
 * Socket handshake middleware to authenticate users via JWT token.
 * Token can be passed via `socket.handshake.auth.token`, query `token`, or Bearer header.
 */
export const socketAuthMiddleware = async (
  socket: Socket,
  next: (err?: Error) => void
) => {
  const token =
    socket.handshake.auth?.token ||
    (typeof socket.handshake.query?.token === "string" ? socket.handshake.query.token : undefined) ||
    socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

  if (token) {
    try {
      const payload = verifyAccessToken(token);
      // Fast DB lookup with 2.5s timeout so socket handshake never hangs
      const userPromise = (async () => {
        const byId = await prisma.user.findUnique({
          where: { id: payload.userId },
          select: { id: true, name: true, email: true, avatar: true },
        });
        if (byId) return byId;
        if (payload.email) {
          return prisma.user.findUnique({
            where: { email: payload.email },
            select: { id: true, name: true, email: true, avatar: true },
          });
        }
        return null;
      })().catch(() => null);

      const user = await Promise.race([
        userPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);

      if (user) {
        socket.data.user = user;
      } else if (payload.userId) {
        const emailPrefix =
          typeof payload.email === "string" && payload.email.includes("@")
            ? payload.email.split("@")[0]
            : undefined;
        socket.data.user = {
          id: payload.userId,
          name: payload.name || emailPrefix || "",
          email: payload.email,
          avatar: payload.avatar || null,
        };
      }
    } catch {
      // Token invalid or DB timeout; proceed as guest/anonymous peer
    }
  }
  next();
};

export default socketAuthMiddleware;

