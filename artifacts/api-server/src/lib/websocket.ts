import { WebSocketServer, WebSocket } from "ws";
import { IncomingMessage } from "http";
import { Server } from "http";
import { logger } from "./logger";

interface SessionClient {
  ws: WebSocket;
  sessionId: string;
  participantId: string;
}

const clients: Map<string, SessionClient> = new Map();

export let wss: WebSocketServer | null = null;

export function initWebSocketServer(server: Server) {
  wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || "", `http://localhost`);
    const sessionId = url.searchParams.get("sessionId") || "";
    const participantId = url.searchParams.get("participantId") || "";

    if (!sessionId || !participantId) {
      ws.close(1008, "sessionId and participantId are required");
      return;
    }

    const clientId = `${sessionId}:${participantId}`;
    clients.set(clientId, { ws, sessionId, participantId });
    logger.info({ sessionId, participantId }, "WebSocket client connected");

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString());
        handleClientMessage(sessionId, participantId, msg);
      } catch (err) {
        logger.error({ err }, "Failed to parse WebSocket message");
      }
    });

    ws.on("close", () => {
      clients.delete(clientId);
      logger.info({ sessionId, participantId }, "WebSocket client disconnected");
      broadcastToSession(sessionId, {
        type: "participant_left",
        participantId,
      });
    });

    ws.on("error", (err) => {
      logger.error({ err, sessionId, participantId }, "WebSocket error");
      clients.delete(clientId);
    });
  });

  logger.info("WebSocket server initialized");
}

function handleClientMessage(
  sessionId: string,
  participantId: string,
  msg: Record<string, unknown>
) {
  if (msg.type === "trigger_sound") {
    broadcastToSession(sessionId, {
      type: "sound_trigger",
      soundId: msg.soundId,
      triggeredBy: msg.participantId,
      participantId,
    });
  } else if (msg.type === "request_mic") {
    broadcastToSession(sessionId, {
      type: "mic_request",
      participantId,
      displayName: msg.displayName,
    });
  } else if (msg.type === "mic_approve") {
    broadcastToSession(sessionId, {
      type: "mic_status_change",
      participantId: msg.targetParticipantId,
      isMicActive: true,
    });
  } else if (msg.type === "mic_deny") {
    broadcastToSession(sessionId, {
      type: "mic_status_change",
      participantId: msg.targetParticipantId,
      isMicActive: false,
    });
  }
}

export function broadcastToSession(
  sessionId: string,
  message: Record<string, unknown>
) {
  const payload = JSON.stringify(message);
  for (const [, client] of clients) {
    if (client.sessionId === sessionId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function getSessionClientCount(sessionId: string): number {
  let count = 0;
  for (const [, client] of clients) {
    if (client.sessionId === sessionId) count++;
  }
  return count;
}
