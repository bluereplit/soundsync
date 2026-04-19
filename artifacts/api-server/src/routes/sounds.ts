import { Router } from "express";
import { db } from "@workspace/db";
import { soundsTable, type Sound } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";
import fsp from "fs/promises";
import {
  CreateSoundBody,
  UpdateSoundBody,
  AddSoundTagsBody,
} from "@workspace/api-zod";
import {
  SOUND_DATA_DIR,
  ensureSoundDir,
  soundFilePath,
  fileExists,
  mimeForExt,
} from "../lib/sound-storage";

const router = Router();

ensureSoundDir();

const ALLOWED_AUDIO_EXTS = new Set(Object.keys({
  ".mp3": 1, ".m4a": 1, ".aac": 1, ".ogg": 1, ".oga": 1, ".opus": 1,
  ".wav": 1, ".flac": 1, ".webm": 1,
}));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === "sidecar") {
      cb(null, true);
      return;
    }
    if (file.fieldname !== "audio") {
      cb(new Error("Unexpected file field"));
      return;
    }
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    const okMime = mime.startsWith("audio/") || mime === "application/ogg" || mime === "application/octet-stream";
    if (!ALLOWED_AUDIO_EXTS.has(ext) || !okMime) {
      cb(new Error(`Unsupported audio type: ${ext} (${mime})`));
      return;
    }
    cb(null, true);
  },
});

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function audioUrlForSound(id: string): string {
  return `/api/sounds/${id}/audio`;
}

function formatSound(s: Sound) {
  return {
    id: s.id,
    name: s.name,
    emoji: s.emoji,
    url: s.url,
    category: s.category,
    volume: s.volume,
    color: s.color,
    description: s.description ?? "",
    tags: s.tags ?? [],
    startTime: s.startTime ?? 0,
    endTime: s.endTime ?? null,
    createdAt: s.createdAt.toISOString(),
  };
}

function normalizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(
    new Set(
      input
        .map((t) => (typeof t === "string" ? t.trim().toLowerCase() : ""))
        .filter((t) => t.length > 0 && t.length <= 64),
    ),
  );
}

// ----------------------------- LIST + SEARCH ----------------------------- //

router.get("/sounds", async (req, res) => {
  try {
    const sounds = await db.select().from(soundsTable);
    res.json(sounds.map(formatSound));
  } catch (err) {
    req.log.error({ err }, "Failed to list sounds");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sounds/search", async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  if (!q) return res.json([]);
  try {
    const sounds = await db.select().from(soundsTable);
    const needle = q.toLowerCase();
    const tokens = needle.split(/\s+/).filter(Boolean);
    const scored = sounds
      .map((s) => {
        const tags = (s.tags ?? []).map((t) => t.toLowerCase());
        const haystack = [
          s.name,
          s.category,
          s.description ?? "",
          tags.join(" "),
        ]
          .join(" \u0001 ")
          .toLowerCase();
        let score = 0;
        if (tags.includes(needle)) score += 100;
        if (s.name.toLowerCase() === needle) score += 80;
        for (const tok of tokens) {
          if (tags.some((t) => t === tok)) score += 30;
          else if (tags.some((t) => t.includes(tok))) score += 15;
          if (s.name.toLowerCase().includes(tok)) score += 10;
          if ((s.description ?? "").toLowerCase().includes(tok)) score += 8;
          if (s.category.toLowerCase().includes(tok)) score += 5;
        }
        if (score === 0 && haystack.includes(needle)) score = 1;
        return { sound: s, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => formatSound(x.sound));
    res.json(scored);
  } catch (err) {
    req.log.error({ err }, "Search failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sounds/tags", async (req, res) => {
  try {
    const sounds = await db.select().from(soundsTable);
    const counts = new Map<string, number>();
    for (const s of sounds) {
      for (const t of s.tags ?? []) {
        const tag = t.toLowerCase();
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    const result = Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Failed to list tags");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ------------------------------- CRUD ----------------------------------- //

router.post("/sounds", async (req, res) => {
  const parsed = CreateSoundBody.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "Invalid request body", issues: parsed.error.issues });
  }
  try {
    const id = randomUUID();
    const data = parsed.data;
    const [sound] = await db
      .insert(soundsTable)
      .values({
        id,
        name: data.name,
        emoji: data.emoji,
        url: data.url,
        category: data.category,
        volume: data.volume,
        color: data.color,
        description: data.description ?? "",
        tags: normalizeTags(data.tags),
        startTime: data.startTime ?? 0,
        endTime: data.endTime ?? null,
      })
      .returning();
    res.status(201).json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to create sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/sounds/:soundId", async (req, res) => {
  try {
    const [sound] = await db
      .select()
      .from(soundsTable)
      .where(eq(soundsTable.id, req.params.soundId));
    if (!sound) return res.status(404).json({ error: "Sound not found" });
    res.json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to get sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/sounds/:soundId", async (req, res) => {
  const parsed = UpdateSoundBody.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "Invalid request body", issues: parsed.error.issues });
  }
  try {
    const update: Record<string, unknown> = { ...parsed.data };
    if (update.tags !== undefined) update.tags = normalizeTags(update.tags);
    const [sound] = await db
      .update(soundsTable)
      .set(update)
      .where(eq(soundsTable.id, req.params.soundId))
      .returning();
    if (!sound) return res.status(404).json({ error: "Sound not found" });
    res.json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to update sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/sounds/:soundId", async (req, res) => {
  try {
    const [existing] = await db
      .select()
      .from(soundsTable)
      .where(eq(soundsTable.id, req.params.soundId));
    if (existing?.filePath) {
      try {
        await fsp.unlink(soundFilePath(existing.filePath));
      } catch {
        /* ignore */
      }
    }
    await db.delete(soundsTable).where(eq(soundsTable.id, req.params.soundId));
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Failed to delete sound");
    res.status(500).json({ error: "Internal server error" });
  }
});

// --------------------------------- TAGS --------------------------------- //

router.post("/sounds/:soundId/tags", async (req, res) => {
  const parsed = AddSoundTagsBody.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "Invalid request body", issues: parsed.error.issues });
  }
  try {
    const [existing] = await db
      .select()
      .from(soundsTable)
      .where(eq(soundsTable.id, req.params.soundId));
    if (!existing) return res.status(404).json({ error: "Sound not found" });
    const merged = normalizeTags([...(existing.tags ?? []), ...parsed.data.tags]);
    const [sound] = await db
      .update(soundsTable)
      .set({ tags: merged })
      .where(eq(soundsTable.id, req.params.soundId))
      .returning();
    res.json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to add tags");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/sounds/:soundId/tags", async (req, res) => {
  const tag = String(req.query.tag ?? "").trim().toLowerCase();
  if (!tag) return res.status(400).json({ error: "tag query param required" });
  try {
    const [existing] = await db
      .select()
      .from(soundsTable)
      .where(eq(soundsTable.id, req.params.soundId));
    if (!existing) return res.status(404).json({ error: "Sound not found" });
    const filtered = (existing.tags ?? []).filter((t) => t.toLowerCase() !== tag);
    const [sound] = await db
      .update(soundsTable)
      .set({ tags: filtered })
      .where(eq(soundsTable.id, req.params.soundId))
      .returning();
    res.json(formatSound(sound));
  } catch (err) {
    req.log.error({ err }, "Failed to remove tag");
    res.status(500).json({ error: "Internal server error" });
  }
});

// ------------------------- UPLOAD + AUDIO STREAM ------------------------ //

/**
 * Upload an audio file (multipart/form-data).
 * Fields:
 *   audio    (file, required) — the audio file
 *   sidecar  (file, optional) — JSON file with { tags?, description?, startTime?, endTime?, name?, emoji?, ... }
 *   meta     (text, optional) — same JSON as a string field instead of a sidecar file
 *   name, emoji, category, color, volume — individual form fields (all optional, override sidecar)
 */
router.post(
  "/sounds/upload",
  upload.fields([
    { name: "audio", maxCount: 1 },
    { name: "sidecar", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const files = req.files as
        | { audio?: Express.Multer.File[]; sidecar?: Express.Multer.File[] }
        | undefined;
      const audio = files?.audio?.[0];
      if (!audio) return res.status(400).json({ error: "audio file required" });

      let sidecarData: Record<string, unknown> = {};
      if (files?.sidecar?.[0]) {
        try {
          sidecarData = JSON.parse(files.sidecar[0].buffer.toString("utf-8"));
        } catch {
          return res.status(400).json({ error: "sidecar JSON is not valid" });
        }
      } else if (typeof req.body.meta === "string" && req.body.meta.trim()) {
        try {
          sidecarData = JSON.parse(req.body.meta);
        } catch {
          return res.status(400).json({ error: "meta JSON is not valid" });
        }
      }

      const id = randomUUID();
      const rawExt = (path.extname(audio.originalname) || "").toLowerCase();
      if (!ALLOWED_AUDIO_EXTS.has(rawExt)) {
        return res
          .status(400)
          .json({ error: `Unsupported audio extension: ${rawExt || "(none)"}` });
      }
      const relativePath = `${id}${rawExt}`;
      const absPath = soundFilePath(relativePath);
      await fsp.writeFile(absPath, audio.buffer);

      const get = (key: string): string | undefined => {
        const fromBody = req.body?.[key];
        if (typeof fromBody === "string" && fromBody.trim()) return fromBody;
        const fromSidecar = sidecarData[key];
        if (typeof fromSidecar === "string" && fromSidecar.trim()) return fromSidecar;
        if (typeof fromSidecar === "number") return String(fromSidecar);
        return undefined;
      };
      const getNumber = (key: string): number | undefined => {
        const v = get(key);
        if (v === undefined) return undefined;
        const n = Number(v);
        return Number.isFinite(n) ? n : undefined;
      };

      const tags = normalizeTags(
        Array.isArray(sidecarData.tags)
          ? sidecarData.tags
          : typeof req.body.tags === "string"
            ? req.body.tags
                .split(",")
                .map((t: string) => t.trim())
                .filter(Boolean)
            : [],
      );

      const baseName = path.basename(audio.originalname, rawExt) || "Sound";
      const name = (get("name") ?? baseName).slice(0, 200);

      const volume = clamp(getNumber("volume") ?? 1, 0, 2);
      const startTime = Math.max(0, getNumber("startTime") ?? 0);
      const endRaw = getNumber("endTime");
      const endTime =
        endRaw != null && Number.isFinite(endRaw) && endRaw > startTime
          ? endRaw
          : null;
      const color = (get("color") ?? "#8b5cf6").slice(0, 32);
      const category = (get("category") ?? "general").slice(0, 64);
      const emoji = (get("emoji") ?? "🎵").slice(0, 16);
      const description = (get("description") ?? "").slice(0, 2000);

      const [sound] = await db
        .insert(soundsTable)
        .values({
          id,
          name,
          emoji,
          url: audioUrlForSound(id),
          filePath: relativePath,
          category,
          volume,
          color,
          description,
          tags,
          startTime,
          endTime,
        })
        .returning();

      res.status(201).json(formatSound(sound));
    } catch (err) {
      req.log.error({ err }, "Upload failed");
      res.status(500).json({ error: "Internal server error" });
    }
  },
);

/** Stream the audio bytes for a sound, with HTTP Range support. */
router.get("/sounds/:soundId/audio", async (req, res) => {
  try {
    const [sound] = await db
      .select()
      .from(soundsTable)
      .where(eq(soundsTable.id, req.params.soundId));
    if (!sound) return res.status(404).json({ error: "Sound not found" });
    if (!sound.filePath) {
      return res
        .status(404)
        .json({ error: "Sound has no local audio file (external url)" });
    }
    const absPath = soundFilePath(sound.filePath);
    if (!(await fileExists(absPath))) {
      return res.status(404).json({ error: "Audio file missing on disk" });
    }
    const stat = await fsp.stat(absPath);
    const total = stat.size;
    const ext = path.extname(absPath);
    const mime = mimeForExt(ext);
    const range = req.headers.range;
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Type", mime);
    res.setHeader("Cache-Control", "public, max-age=3600");

    if (!range) {
      res.setHeader("Content-Length", total);
      fs.createReadStream(absPath).pipe(res);
      return;
    }

    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m) {
      res.status(416).setHeader("Content-Range", `bytes */${total}`).end();
      return;
    }
    let start: number;
    let end: number;
    if (m[1] === "" && m[2] !== "") {
      // Suffix range: bytes=-N → last N bytes
      const suffix = Number(m[2]);
      if (!Number.isFinite(suffix) || suffix <= 0) {
        res.status(416).setHeader("Content-Range", `bytes */${total}`).end();
        return;
      }
      start = Math.max(0, total - suffix);
      end = total - 1;
    } else {
      start = m[1] ? Number(m[1]) : 0;
      end = m[2] ? Number(m[2]) : total - 1;
    }
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end < start ||
      start >= total
    ) {
      res.status(416).setHeader("Content-Range", `bytes */${total}`).end();
      return;
    }
    if (end >= total) end = total - 1;
    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
    res.setHeader("Content-Length", end - start + 1);
    fs.createReadStream(absPath, { start, end }).pipe(res);
  } catch (err) {
    req.log.error({ err }, "Failed to stream audio");
    res.status(500).end();
  }
});

// --------------------------- STARTUP SEEDING ---------------------------- //

interface SeedEntry {
  url: string;
  filename: string;
  name: string;
  emoji: string;
  category: string;
  color: string;
  description: string;
  tags: string[];
}

const SEED_SOUNDS: SeedEntry[] = [
  {
    url: "https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg",
    filename: "clang.ogg",
    name: "Clang",
    emoji: "🔔",
    category: "fx",
    color: "#f59e0b",
    description: "A bright metallic clang with a wobble tail.",
    tags: ["metal", "bell", "cartoon", "impact"],
  },
  {
    url: "https://actions.google.com/sounds/v1/cartoon/concussive_hit_guitar_boing.ogg",
    filename: "boing.ogg",
    name: "Boing",
    emoji: "🎯",
    category: "fx",
    color: "#10b981",
    description: "Cartoon guitar boing — perfect for misses and bonks.",
    tags: ["cartoon", "comedy", "spring"],
  },
  {
    url: "https://actions.google.com/sounds/v1/ambiences/forest_ambience.ogg",
    filename: "forest.ogg",
    name: "Forest",
    emoji: "🌲",
    category: "ambient",
    color: "#22c55e",
    description: "Gentle forest ambience with birds and wind in leaves.",
    tags: ["ambient", "nature", "forest", "outdoor", "calm"],
  },
  {
    url: "https://actions.google.com/sounds/v1/ambiences/coastal_waves.ogg",
    filename: "waves.ogg",
    name: "Ocean Waves",
    emoji: "🌊",
    category: "ambient",
    color: "#3b82f6",
    description: "Calming coastal waves washing on a beach.",
    tags: ["ambient", "nature", "ocean", "water", "calm"],
  },
  {
    url: "https://actions.google.com/sounds/v1/weather/rain_on_roof.ogg",
    filename: "rain.ogg",
    name: "Rain",
    emoji: "🌧️",
    category: "ambient",
    color: "#60a5fa",
    description: "Steady rainfall pattering on a rooftop.",
    tags: ["ambient", "nature", "rain", "weather", "calm"],
  },
  {
    url: "https://actions.google.com/sounds/v1/cartoon/cartoon_boing.ogg",
    filename: "spring.ogg",
    name: "Spring",
    emoji: "🌀",
    category: "fx",
    color: "#a855f7",
    description: "Quick spring boing for transitions.",
    tags: ["cartoon", "spring", "transition"],
  },
  {
    url: "https://actions.google.com/sounds/v1/human_voices/crowd_cheer.ogg",
    filename: "cheer.ogg",
    name: "Cheer",
    emoji: "🎉",
    category: "human",
    color: "#ec4899",
    description: "Enthusiastic crowd cheering and applause.",
    tags: ["crowd", "cheer", "applause", "celebration", "human"],
  },
  {
    url: "https://actions.google.com/sounds/v1/human_voices/laughing.ogg",
    filename: "laugh.ogg",
    name: "Laughter",
    emoji: "😂",
    category: "human",
    color: "#fbbf24",
    description: "Group of people laughing.",
    tags: ["crowd", "laugh", "human", "comedy"],
  },
];

async function downloadTo(url: string, dest: string): Promise<void> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Failed to fetch ${url}: ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await fsp.writeFile(dest, buf);
}

// A stable, arbitrary key so concurrent processes serialize on the same lock.
const SEED_LOCK_KEY = 8675309;

export async function seedSoundsIfEmpty(log: {
  info: (...a: unknown[]) => void;
  warn: (...a: unknown[]) => void;
}): Promise<void> {
  ensureSoundDir();
  // Try to grab a Postgres advisory lock; if another instance holds it, skip.
  const lockRes = await db.execute(
    sql`SELECT pg_try_advisory_lock(${SEED_LOCK_KEY}) AS got`,
  );
  // drizzle returns rows as { rows: [...] } for some drivers and as array for others
  const lockRows = (lockRes as unknown as { rows?: Array<{ got: boolean }> }).rows
    ?? (lockRes as unknown as Array<{ got: boolean }>);
  const got = Array.isArray(lockRows) && lockRows[0]?.got === true;
  if (!got) {
    log.info("Another instance is seeding; skipping");
    return;
  }
  try {
    const existing = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(soundsTable);
    if ((existing[0]?.count ?? 0) > 0) return;
    log.info({ dir: SOUND_DATA_DIR }, "Seeding initial sound library");

    for (const seed of SEED_SOUNDS) {
      const id = randomUUID();
      const ext = path.extname(seed.filename) || ".ogg";
      const rel = `${id}${ext}`;
      const abs = soundFilePath(rel);
      try {
        await downloadTo(seed.url, abs);
        await db.insert(soundsTable).values({
          id,
          name: seed.name,
          emoji: seed.emoji,
          url: audioUrlForSound(id),
          filePath: rel,
          category: seed.category,
          volume: 1,
          color: seed.color,
          description: seed.description,
          tags: seed.tags,
          startTime: 0,
          endTime: null,
        });
        log.info({ name: seed.name }, "Seeded sound");
      } catch (e) {
        log.warn({ err: e, name: seed.name }, "Could not seed sound (skipped)");
      }
    }
  } finally {
    try {
      await db.execute(sql`SELECT pg_advisory_unlock(${SEED_LOCK_KEY})`);
    } catch {
      /* ignore */
    }
  }
}

export default router;
