import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";
import { integer, text, sqliteTable, sql } from "drizzle-orm/sqlite-core";
import { assistants } from "./assistants";

neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle({ client: pool, schema });

export const widgets = sqliteTable("widgets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  assistantId: integer("assistant_id").notNull().references(() => assistants.id, { onDelete: "cascade" }),
  embedCode: text("embed_code").notNull(),
  configuration: text("configuration", { mode: "json" }),
  theme: text("theme").default("blue"),
  position: text("position").default("bottom-right"),
  welcomeMessage: text("welcome_message").default("¡Hola! ¿Cómo puedo ayudarte hoy?"),
  size: text("size").default("medium"),
  isActive: integer("is_active", { mode: "boolean" }).default(true),
  enableMessageBuffer: integer("enable_message_buffer", { mode: "boolean" }).default(false),
  bufferDelaySeconds: integer("buffer_delay_seconds").default(5),
  enableHumanizedResponses: integer("enable_humanized_responses", { mode: "boolean" }).default(false),
  responseDelaySeconds: integer("response_delay_seconds").default(2),
  maxResponseMessages: integer("max_response_messages").default(4),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`)
});