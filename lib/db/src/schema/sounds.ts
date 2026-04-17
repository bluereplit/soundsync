import { pgTable, text, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const soundsTable = pgTable("sounds", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull(),
  url: text("url").notNull(),
  category: text("category").notNull().default("general"),
  volume: real("volume").notNull().default(1.0),
  color: text("color").notNull().default("#6366f1"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertSoundSchema = createInsertSchema(soundsTable).omit({ createdAt: true });
export type InsertSound = z.infer<typeof insertSoundSchema>;
export type Sound = typeof soundsTable.$inferSelect;
