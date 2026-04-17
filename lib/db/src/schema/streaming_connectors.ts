import { pgTable, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const streamingConnectorsTable = pgTable("streaming_connectors", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull().default("icecast"),
  url: text("url").notNull(),
  mountPoint: text("mount_point"),
  password: text("password"),
  isActive: boolean("is_active").notNull().default(false),
  listenerCount: integer("listener_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertStreamingConnectorSchema = createInsertSchema(streamingConnectorsTable).omit({ createdAt: true, listenerCount: true, isActive: true });
export type InsertStreamingConnector = z.infer<typeof insertStreamingConnectorSchema>;
export type StreamingConnector = typeof streamingConnectorsTable.$inferSelect;
