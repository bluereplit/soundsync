import { Router } from "express";
import { db } from "@workspace/db";
import {
  sessionsTable,
  participantsTable,
} from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { broadcastToSession, getSessionClientCount } from "../lib/websocket";
import {
  CreateSessionBody,
  JoinSessionBody,
} from "@workspace/api-zod";

const router = Router();

function generateJoinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

router.get("/sessions", async (req, res) => {
  try {
    const sessions = await db.select().from(sessionsTable).where(eq(sessionsTable.isActive, true));
    res.json(sessions.map((s) => ({
      id: s.id,
      name: s.name,
      joinCode: s.joinCode,
      hostId: s.hostId,
      participantCount: getSessionClientCount(s.id),
      isActive: s.isActive,
      createdAt: s.createdAt.toISOString(),
    })));
  } catch (err) {
    req.log.error({ err }, "Failed to list sessions");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sessions", async (req, res) => {
  const parsed = CreateSessionBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body", issues: parsed.error.issues });
  }
  const { name, hostName } = parsed.data;

  try {
    const hostId = randomUUID();
    const sessionId = randomUUID();
    let joinCode = generateJoinCode();

    const existing = await db.select().from(sessionsTable).where(eq(sessionsTable.joinCode, joinCode));
    while (existing.length > 0) {
      joinCode = generateJoinCode();
    }

    const [session] = await db.insert(sessionsTable).values({
      id: sessionId,
      name,
      joinCode,
      hostId,
    }).returning();

    const [host] = await db.insert(participantsTable).values({
      id: hostId,
      sessionId,
      displayName: hostName,
      role: "musician",
    }).returning();

    res.status(201).json({
      id: session.id,
      name: session.name,
      joinCode: session.joinCode,
      hostId: session.hostId,
      participantCount: 1,
      isActive: session.isActive,
      createdAt: session.createdAt.toISOString(),
      _host: host,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create session");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sessions/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  try {
    const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, sessionId));
    if (!session) return res.status(404).json({ error: "Session not found" });
    res.json({
      id: session.id,
      name: session.name,
      joinCode: session.joinCode,
      hostId: session.hostId,
      participantCount: getSessionClientCount(session.id),
      isActive: session.isActive,
      createdAt: session.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get session");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/sessions/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  try {
    await db.update(sessionsTable).set({ isActive: false }).where(eq(sessionsTable.id, sessionId));
    broadcastToSession(sessionId, { type: "session_ended" });
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Failed to delete session");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sessions/:sessionId/join", async (req, res) => {
  const { sessionId } = req.params;
  const parsed = JoinSessionBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body", issues: parsed.error.issues });
  }

  try {
    const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, sessionId));
    if (!session) return res.status(404).json({ error: "Session not found" });

    const participantId = randomUUID();
    const [participant] = await db.insert(participantsTable).values({
      id: participantId,
      sessionId,
      displayName: parsed.data.displayName,
      role: parsed.data.role,
    }).returning();

    await db.update(sessionsTable)
      .set({ participantCount: sql`${sessionsTable.participantCount} + 1` })
      .where(eq(sessionsTable.id, sessionId));

    broadcastToSession(sessionId, {
      type: "participant_joined",
      participant: {
        id: participant.id,
        sessionId: participant.sessionId,
        displayName: participant.displayName,
        role: participant.role,
        isMicActive: participant.isMicActive,
        joinedAt: participant.joinedAt.toISOString(),
      },
    });

    const wsHost = req.headers.host || "localhost";
    const wsUrl = `ws://${wsHost}/ws?sessionId=${sessionId}&participantId=${participantId}`;

    res.json({
      session: {
        id: session.id,
        name: session.name,
        joinCode: session.joinCode,
        hostId: session.hostId,
        participantCount: getSessionClientCount(session.id) + 1,
        isActive: session.isActive,
        createdAt: session.createdAt.toISOString(),
      },
      participant: {
        id: participant.id,
        sessionId: participant.sessionId,
        displayName: participant.displayName,
        role: participant.role,
        isMicActive: participant.isMicActive,
        joinedAt: participant.joinedAt.toISOString(),
      },
      wsUrl,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to join session");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sessions/:sessionId/participants", async (req, res) => {
  const { sessionId } = req.params;
  try {
    const participants = await db.select().from(participantsTable).where(eq(participantsTable.sessionId, sessionId));
    res.json(participants.map((p) => ({
      id: p.id,
      sessionId: p.sessionId,
      displayName: p.displayName,
      role: p.role,
      isMicActive: p.isMicActive,
      joinedAt: p.joinedAt.toISOString(),
    })));
  } catch (err) {
    req.log.error({ err }, "Failed to list participants");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sessions/:sessionId/stats", async (req, res) => {
  const { sessionId } = req.params;
  try {
    const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, sessionId));
    if (!session) return res.status(404).json({ error: "Session not found" });

    const participants = await db.select().from(participantsTable).where(eq(participantsTable.sessionId, sessionId));

    const listenerCount = participants.filter((p) => p.role === "listener").length;
    const performerCount = participants.filter((p) => p.role === "performer").length;
    const musicianCount = participants.filter((p) => p.role === "musician").length;
    const activeStreamers = participants.filter((p) => p.isMicActive).length;
    const uptimeSeconds = Math.floor((Date.now() - session.createdAt.getTime()) / 1000);

    res.json({
      sessionId,
      participantCount: participants.length,
      listenerCount,
      performerCount,
      musicianCount,
      soundsPlayedTotal: session.soundsPlayedTotal,
      uptimeSeconds,
      activeStreamers,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get session stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
