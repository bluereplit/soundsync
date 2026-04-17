import { Router } from "express";
import { db } from "@workspace/db";
import { soundsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import {
  CreateSoundBody,
  UpdateSoundBody,
} from "@workspace/api-zod";

const router = Router();

function formatSound(s: typeof soundsTable.$inferSelect) {
  return {
    id: s.id,
    name: s.name,
    emoji: s.emoji,
    url: s.url,
    category: s.category,
    volume: s.volume,
    color: s.color,
    createdAt: s.createdAt.toISOString(),
  };
}

router.get("/sounds", async (req, res) => {
  try {
    const sounds = await db.select().from(soundsTable);
    res.json(sounds.map(formatSound));
  } catch (err) {
    req.log.error({ err }, "Failed to list sounds");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/sounds", async (req, res) => {
  const parsed = CreateSoundBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body", issues: parsed.error.issues });
  }

  try {
    const [sound] = await db.insert(soundsTable).values({
      id: randomUUID(),
      ...parsed.data,
    }).returning();
    res.status(201).json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to create sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sounds/:soundId", async (req, res) => {
  const { soundId } = req.params;
  try {
    const [sound] = await db.select().from(soundsTable).where(eq(soundsTable.id, soundId));
    if (!sound) return res.status(404).json({ error: "Sound not found" });
    res.json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to get sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/sounds/:soundId", async (req, res) => {
  const { soundId } = req.params;
  const parsed = UpdateSoundBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body", issues: parsed.error.issues });
  }

  try {
    const [sound] = await db.update(soundsTable)
      .set(parsed.data)
      .where(eq(soundsTable.id, soundId))
      .returning();
    if (!sound) return res.status(404).json({ error: "Sound not found" });
    res.json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to update sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/sounds/:soundId", async (req, res) => {
  const { soundId } = req.params;
  try {
    await db.delete(soundsTable).where(eq(soundsTable.id, soundId));
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Failed to delete sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
