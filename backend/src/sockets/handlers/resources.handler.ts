import crypto from "node:crypto";
import type { Server, Socket } from "socket.io";
import { roomStateManager } from "../state/roomState.manager.ts";
import { getAuthorizedRoomContext } from "../utils/roomAuth.ts";
import type {
  AddResourcePayload,
  DeleteResourcePayload,
  PinnedResource,
  ScratchpadState,
  UpdateScratchpadPayload,
} from "../types/socket.types.ts";

const MAX_URL_LENGTH = 500;
const MAX_LABEL_LENGTH = 80;
const MAX_SCRATCHPAD_CHARS = 50_000;

const ALLOWED_LANGUAGES = new Set([
  "plaintext",
  "javascript",
  "typescript",
  "python",
  "java",
  "cpp",
  "sql",
  "json",
  "html",
  "css",
  "markdown",
]);

function normalizeSafeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Socket.io handlers for Tool 3: Pinned Links / Resources and Shared Code Scratchpad.
 */
export const registerResourceHandlers = (io: Server, socket: Socket): void => {
  socket.on("resource:get-all", (payload: { roomId: string }) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;
    socket.emit("resource:history", roomStateManager.getResources(ctx.canonicalId));
  });

  socket.on("resource:add", (payload: AddResourcePayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const safeUrl = normalizeSafeHttpUrl(payload?.url);
    if (!safeUrl) {
      socket.emit("resource:error", {
        message: "Please provide a valid http:// or https:// URL (max 500 chars).",
      });
      return;
    }

    const rawLabel = typeof payload?.label === "string" ? payload.label.trim() : "";
    let fallbackLabel = safeUrl;
    try {
      fallbackLabel = new URL(safeUrl).hostname;
    } catch {
      // Keep raw URL fallback
    }

    const resource: PinnedResource = {
      id: crypto.randomUUID(),
      roomId: ctx.canonicalId,
      url: safeUrl,
      label: (rawLabel || fallbackLabel).slice(0, MAX_LABEL_LENGTH),
      addedBy: {
        id: ctx.userId,
        name: ctx.userName,
      },
      createdAt: new Date().toISOString(),
    };

    const saved = roomStateManager.addResource(ctx.canonicalId, resource);
    if (!saved) {
      socket.emit("resource:error", {
        message: "Maximum of 30 pinned links reached for this room.",
      });
      return;
    }

    io.to(ctx.targetRooms).emit("resource:added", saved);
  });

  socket.on("resource:delete", (payload: DeleteResourcePayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx || typeof payload?.resourceId !== "string" || !payload.resourceId) return;

    const deleted = roomStateManager.deleteResource(
      ctx.canonicalId,
      payload.resourceId,
      ctx.userId,
      ctx.isHost
    );
    if (!deleted) return;

    io.to(ctx.targetRooms).emit("resource:deleted", {
      roomId: ctx.canonicalId,
      resourceId: payload.resourceId,
    });
  });

  socket.on("scratchpad:get", (payload: { roomId: string }) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const existing = roomStateManager.getScratchpad(ctx.canonicalId);
    socket.emit(
      "scratchpad:sync",
      existing || {
        roomId: ctx.canonicalId,
        language: "javascript",
        content: "",
        updatedBy: null,
        updatedAt: new Date().toISOString(),
      }
    );
  });

  socket.on("scratchpad:update", (payload: UpdateScratchpadPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const existing = roomStateManager.getScratchpad(ctx.canonicalId);
    const language =
      typeof payload?.language === "string" && ALLOWED_LANGUAGES.has(payload.language)
        ? payload.language
        : existing?.language || "javascript";
    const content =
      typeof payload?.content === "string"
        ? payload.content.slice(0, MAX_SCRATCHPAD_CHARS)
        : existing?.content || "";

    const nextState: ScratchpadState = {
      roomId: ctx.canonicalId,
      language,
      content,
      updatedBy: {
        id: ctx.userId,
        name: ctx.userName,
      },
      updatedAt: new Date().toISOString(),
    };

    roomStateManager.setScratchpad(ctx.canonicalId, nextState);
    io.to(ctx.targetRooms).emit("scratchpad:sync", nextState);
  });
};

export default registerResourceHandlers;
