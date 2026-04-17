import { Router } from "express";
import { db } from "@workspace/db";
import { streamingConnectorsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import {
  CreateStreamingConnectorBody,
  UpdateStreamingConnectorBody,
  ToggleStreamingConnectorBody,
} from "@workspace/api-zod";

const router = Router();

function formatConnector(c: typeof streamingConnectorsTable.$inferSelect) {
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    url: c.url,
    mountPoint: c.mountPoint,
    password: c.password,
    isActive: c.isActive,
    listenerCount: c.listenerCount,
    createdAt: c.createdAt.toISOString(),
  };
}

router.get("/streaming/connectors", async (req, res) => {
  try {
    const connectors = await db.select().from(streamingConnectorsTable);
    res.json(connectors.map(formatConnector));
  } catch (err) {
    req.log.error({ err }, "Failed to list streaming connectors");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/streaming/connectors", async (req, res) => {
  const parsed = CreateStreamingConnectorBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body", issues: parsed.error.issues });
  }

  try {
    const [connector] = await db.insert(streamingConnectorsTable).values({
      id: randomUUID(),
      ...parsed.data,
    }).returning();
    res.status(201).json(formatConnector(connector));
  } catch (err) {
    req.log.error({ err }, "Failed to create streaming connector");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/streaming/connectors/:connectorId", async (req, res) => {
  const { connectorId } = req.params;
  try {
    const [connector] = await db.select().from(streamingConnectorsTable).where(eq(streamingConnectorsTable.id, connectorId));
    if (!connector) return res.status(404).json({ error: "Connector not found" });
    res.json(formatConnector(connector));
  } catch (err) {
    req.log.error({ err }, "Failed to get streaming connector");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/streaming/connectors/:connectorId", async (req, res) => {
  const { connectorId } = req.params;
  const parsed = UpdateStreamingConnectorBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body", issues: parsed.error.issues });
  }

  try {
    const [connector] = await db.update(streamingConnectorsTable)
      .set(parsed.data)
      .where(eq(streamingConnectorsTable.id, connectorId))
      .returning();
    if (!connector) return res.status(404).json({ error: "Connector not found" });
    res.json(formatConnector(connector));
  } catch (err) {
    req.log.error({ err }, "Failed to update streaming connector");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/streaming/connectors/:connectorId", async (req, res) => {
  const { connectorId } = req.params;
  try {
    await db.delete(streamingConnectorsTable).where(eq(streamingConnectorsTable.id, connectorId));
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Failed to delete streaming connector");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/streaming/connectors/:connectorId/toggle", async (req, res) => {
  const { connectorId } = req.params;
  const parsed = ToggleStreamingConnectorBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body", issues: parsed.error.issues });
  }

  try {
    const [connector] = await db.update(streamingConnectorsTable)
      .set({ isActive: parsed.data.active })
      .where(eq(streamingConnectorsTable.id, connectorId))
      .returning();
    if (!connector) return res.status(404).json({ error: "Connector not found" });
    res.json(formatConnector(connector));
  } catch (err) {
    req.log.error({ err }, "Failed to toggle streaming connector");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
