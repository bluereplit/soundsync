import { pgTable, text, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const soundsTable = pgTable("sounds", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull(),
  // Public URL the client uses to fetch the audio. For locally-stored files
  // this is `/api/sounds/<id>/audio`; for legacy entries it may be an
  // external URL.
  url: text("url").notNull(),
  // Path on disk for locally-stored audio (relative to the data dir).
  // Null for entries that reference an external URL.
  filePath: text("file_path"),
  category: text("category").notNull().default("general"),
  volume: real("volume").notNull().default(1.0),
  color: text("color").notNull().default("#6366f1"),
  // Searchable free-text description / lyric / quote attached to the sound.
  description: text("description").notNull().default(""),
  // Searchable tags. Stored as a Postgres text[].
  tags: text("tags").array().notNull().default([]),
  // Optional playback window into the audio file, in seconds.
  startTime: real("start_time").notNull().default(0),
  endTime: real("end_time"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertSoundSchema = createInsertSchema(soundsTable).omit({ createdAt: true });
export type InsertSound = z.infer<typeof insertSoundSchema>;
export type Sound = typeof soundsTable.$inferSelect;
