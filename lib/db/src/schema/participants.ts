import { pgTable, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const participantsTable = pgTable("participants", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role").notNull().default("listener"),
  isMicActive: boolean("is_mic_active").notNull().default(false),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export const insertParticipantSchema = createInsertSchema(participantsTable).omit({ joinedAt: true, isMicActive: true });
export type InsertParticipant = z.infer<typeof insertParticipantSchema>;
export type Participant = typeof participantsTable.$inferSelect;
