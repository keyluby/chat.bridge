import { pgTable, text, serial, integer, boolean, timestamp, json, varchar } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const agencies = pgTable("agencies", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  description: text("description"),
  logo: text("logo"),
  customDomain: varchar("custom_domain", { length: 255 }),
  contactEmail: varchar("contact_email", { length: 255 }),
  contactPhone: varchar("contact_phone", { length: 50 }),
  // N8N Configuration
  n8nApiKey: text("n8n_api_key"),
  n8nBaseUrl: varchar("n8n_base_url", { length: 255 }).default("https://n8n.replyhub.io"),
  // Branding colors for white-label
  primaryColor: varchar("primary_color", { length: 7 }).default("#2563eb"),
  secondaryColor: varchar("secondary_color", { length: 7 }).default("#64748b"),
  accentColor: varchar("accent_color", { length: 7 }).default("#059669"),
  backgroundColor: varchar("background_color", { length: 7 }).default("#f8fafc"),
  textColor: varchar("text_color", { length: 7 }).default("#1e293b"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const clients = pgTable("clients", {
  id: serial("id").primaryKey(),
  agencyId: integer("agency_id").references(() => agencies.id).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  domain: varchar("domain", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }),
  industry: varchar("industry", { length: 100 }),
  contactPerson: varchar("contact_person", { length: 255 }),
  description: text("description"),
  logo: text("logo"),
  dashboardEmail: varchar("dashboard_email", { length: 255 }),
  dashboardPassword: varchar("dashboard_password", { length: 255 }),
  status: varchar("status", { length: 50 }).default("active").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const assistants = pgTable("assistants", {
  id: serial("id").primaryKey(),
  clientId: integer("client_id").references(() => clients.id),
  name: varchar("name", { length: 255 }).notNull(),
  n8nWebhookUrl: text("n8n_webhook_url"),
  n8nWebhookSecret: varchar("n8n_webhook_secret", { length: 255 }),
  logo: text("logo"),
  isActive: boolean("is_active").default(true).notNull(),
  webhookVerified: boolean("webhook_verified").default(false).notNull(),
  lastVerifiedWebhookUrl: text("last_verified_webhook_url"),
  webhookVerifiedAt: timestamp("webhook_verified_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const widgets = pgTable("widgets", {
  id: serial("id").primaryKey(),
  assistantId: integer("assistant_id").references(() => assistants.id).notNull(),
  embedCode: text("embed_code").notNull(),
  configuration: json("configuration").notNull(),
  theme: varchar("theme", { length: 50 }).default("blue").notNull(),
  position: varchar("position", { length: 50 }).default("bottom-right").notNull(),
  welcomeMessage: text("welcome_message").default("Hi! How can I help you today?").notNull(),
  size: varchar("size", { length: 50 }).default("medium").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  // Message buffer settings
  enableMessageBuffer: boolean("enable_message_buffer").default(false).notNull(),
  bufferDelaySeconds: integer("buffer_delay_seconds").default(5).notNull(),
  // Humanized responses settings
  enableHumanizedResponses: boolean("enable_humanized_responses").default(false).notNull(),
  responseDelaySeconds: integer("response_delay_seconds").default(2).notNull(),
  maxResponseMessages: integer("max_response_messages").default(4).notNull(),
  // Client permissions - what clients can modify
  clientCanEditWelcomeMessage: boolean("client_can_edit_welcome_message").default(true).notNull(),
  clientCanEditSubtext: boolean("client_can_edit_subtext").default(true).notNull(),
  clientCanEditLogo: boolean("client_can_edit_logo").default(true).notNull(),
  clientCanEditColors: boolean("client_can_edit_colors").default(true).notNull(),
  clientCanEditPosition: boolean("client_can_edit_position").default(true).notNull(),
  clientCanEditSize: boolean("client_can_edit_size").default(true).notNull(),
  clientCanEditHumanizedResponses: boolean("client_can_edit_humanized_responses").default(true).notNull(),
  clientCanEditFileUpload: boolean("client_can_edit_file_upload").default(true).notNull(),
  clientCanEditAudio: boolean("client_can_edit_audio").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  assistantId: integer("assistant_id").references(() => assistants.id).notNull(),
  sessionId: varchar("session_id", { length: 255 }).notNull(),
  userId: varchar("user_id", { length: 255 }),
  status: varchar("status", { length: 50 }).default("active").notNull(),
  isHumanTaken: boolean("is_human_taken").default(false).notNull(),
  humanAgentId: integer("human_agent_id").references(() => agencies.id),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  endedAt: timestamp("ended_at"),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").references(() => conversations.id).notNull(),
  content: text("content").notNull(),
  sender: varchar("sender", { length: 50 }).notNull(), // 'user', 'ai', 'human'
  messageType: varchar("message_type", { length: 50 }).default("text").notNull(),
  metadata: json("metadata"),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

// Evolution API WhatsApp Integration tables
export const evolutionWhatsappInstances = pgTable("evolution_whatsapp_instances", {
  id: serial("id").primaryKey(),
  assistantId: integer("assistant_id").references(() => assistants.id).notNull(),
  // Evolution API fields (legacy support)
  instanceName: varchar("instance_name", { length: 255 }),
  instanceId: varchar("instance_id", { length: 255 }),
  apiKey: text("api_key"),
  evolutionApiUrl: text("evolution_api_url"),
  // WhatsApp Business API fields (Coexistence)
  accessToken: text("access_token"),
  wabaId: varchar("waba_id", { length: 255 }),
  phoneNumberId: varchar("phone_number_id", { length: 255 }),
  businessDisplayName: varchar("business_display_name", { length: 255 }),
  // Common fields
  phoneNumber: varchar("phone_number", { length: 50 }),
  displayName: varchar("display_name", { length: 255 }),
  qrCode: text("qr_code"),
  connectionStatus: varchar("connection_status", { length: 50 }).default("disconnected").notNull(),
  webhookUrl: text("webhook_url"),
  webhookToken: varchar("webhook_token", { length: 255 }),
  integrationType: varchar("integration_type", { length: 50 }).default("evolution-api").notNull(), // 'evolution-api' or 'whatsapp-business'
  isActive: boolean("is_active").default(true).notNull(),
  lastConnectionAt: timestamp("last_connection_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const socialMediaIntegrations = pgTable("social_media_integrations", {
  id: serial("id").primaryKey(),
  assistantId: integer("assistant_id").references(() => assistants.id).notNull(),
  platform: varchar("platform", { length: 50 }).notNull(), // 'whatsapp', 'facebook_messenger', 'instagram_direct'
  platformAccountId: varchar("platform_account_id", { length: 255 }).notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at"),
  pageId: varchar("page_id", { length: 255 }), // For Facebook/Instagram
  pageName: varchar("page_name", { length: 255 }),
  configuration: json("configuration"), // Platform-specific settings
  isActive: boolean("is_active").default(true).notNull(),
  status: varchar("status", { length: 50 }).default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Configuraciones específicas por canal
export const channelConfigurations = pgTable("channel_configurations", {
  id: serial("id").primaryKey(),
  assistantId: integer("assistant_id").references(() => assistants.id).notNull(),
  platform: varchar("platform", { length: 50 }).notNull(), // 'whatsapp', 'facebook_messenger', 'instagram_direct', 'web_widget'
  
  // Configuraciones de respuestas humanizadas
  enableHumanizedResponses: boolean("enable_humanized_responses").default(false).notNull(),
  responseDelaySeconds: integer("response_delay_seconds").default(2).notNull(),
  maxResponseMessages: integer("max_response_messages").default(4).notNull(),
  
  // Configuraciones de buffer de mensajes
  enableMessageBuffer: boolean("enable_message_buffer").default(false).notNull(),
  bufferDelaySeconds: integer("buffer_delay_seconds").default(5).notNull(),
  
  // Configuraciones de procesamiento multimedia
  enableAudioTranscription: boolean("enable_audio_transcription").default(true).notNull(),
  enableImageAnalysis: boolean("enable_image_analysis").default(true).notNull(),
  enableDocumentProcessing: boolean("enable_document_processing").default(true).notNull(),
  enableLocationHandling: boolean("enable_location_handling").default(false).notNull(),
  
  // Configuraciones específicas por plataforma
  platformSpecificConfig: json("platform_specific_config"), // Configuraciones únicas por plataforma
  
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Relations
export const agenciesRelations = relations(agencies, ({ many }) => ({
  clients: many(clients),
  conversations: many(conversations),
}));

export const clientsRelations = relations(clients, ({ one, many }) => ({
  agency: one(agencies, {
    fields: [clients.agencyId],
    references: [agencies.id],
  }),
  assistants: many(assistants),
}));

export const assistantsRelations = relations(assistants, ({ one, many }) => ({
  client: one(clients, {
    fields: [assistants.clientId],
    references: [clients.id],
  }),
  widgets: many(widgets),
  conversations: many(conversations),
  evolutionWhatsappInstances: many(evolutionWhatsappInstances),
  socialMediaIntegrations: many(socialMediaIntegrations),
  channelConfigurations: many(channelConfigurations),
}));

export const widgetsRelations = relations(widgets, ({ one }) => ({
  assistant: one(assistants, {
    fields: [widgets.assistantId],
    references: [assistants.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  assistant: one(assistants, {
    fields: [conversations.assistantId],
    references: [assistants.id],
  }),
  humanAgent: one(agencies, {
    fields: [conversations.humanAgentId],
    references: [agencies.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));

export const evolutionWhatsappInstancesRelations = relations(evolutionWhatsappInstances, ({ one }) => ({
  assistant: one(assistants, {
    fields: [evolutionWhatsappInstances.assistantId],
    references: [assistants.id],
  }),
}));

export const socialMediaIntegrationsRelations = relations(socialMediaIntegrations, ({ one }) => ({
  assistant: one(assistants, {
    fields: [socialMediaIntegrations.assistantId],
    references: [assistants.id],
  }),
}));

export const channelConfigurationsRelations = relations(channelConfigurations, ({ one }) => ({
  assistant: one(assistants, {
    fields: [channelConfigurations.assistantId],
    references: [assistants.id],
  }),
}));

// Insert schemas
export const insertAgencySchema = createInsertSchema(agencies).omit({
  id: true,
  createdAt: true,
});

export const insertClientSchema = createInsertSchema(clients).omit({
  id: true,
  createdAt: true,
});

export const insertAssistantSchema = createInsertSchema(assistants).omit({
  id: true,
  createdAt: true,
});

export const insertWidgetSchema = createInsertSchema(widgets).omit({
  id: true,
  createdAt: true,
  embedCode: true,
}).extend({
  poweredByText: z.string().optional(),
  brandName: z.string().optional(),
  showPoweredBy: z.boolean().default(true),
  assistantSubtext: z.string().default("AI Agent"),
  logoUrl: z.string().optional(),
  headerBackgroundColor: z.string().optional(),
  headerTextColor: z.string().default("#ffffff"),
  enableAudio: z.boolean().default(false),
  enableFileUpload: z.boolean().default(false),
  assistantIconUrl: z.string().optional(),
  customColor: z.string().optional(),
  enableMessageBuffer: z.boolean().default(false),
  bufferDelaySeconds: z.number().min(3).max(30).default(5),
  enableHumanizedResponses: z.boolean().default(false),
  responseDelaySeconds: z.number().min(1).max(10).default(2),
  maxResponseMessages: z.number().min(1).max(6).default(4)
});

export const insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  startedAt: true,
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  timestamp: true,
});

export const insertEvolutionWhatsappInstanceSchema = createInsertSchema(evolutionWhatsappInstances).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertChannelConfigurationSchema = createInsertSchema(channelConfigurations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertSocialMediaIntegrationSchema = createInsertSchema(socialMediaIntegrations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Types
export type Agency = typeof agencies.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Assistant = typeof assistants.$inferSelect;
export type Widget = typeof widgets.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type EvolutionWhatsappInstance = typeof evolutionWhatsappInstances.$inferSelect;
export type SocialMediaIntegration = typeof socialMediaIntegrations.$inferSelect;
export type ChannelConfiguration = typeof channelConfigurations.$inferSelect;

export type InsertAgency = z.infer<typeof insertAgencySchema>;
export type InsertClient = z.infer<typeof insertClientSchema>;
export type InsertAssistant = z.infer<typeof insertAssistantSchema>;
export type InsertWidget = z.infer<typeof insertWidgetSchema>;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type InsertEvolutionWhatsappInstance = z.infer<typeof insertEvolutionWhatsappInstanceSchema>;
export type InsertSocialMediaIntegration = z.infer<typeof insertSocialMediaIntegrationSchema>;
export type InsertChannelConfiguration = z.infer<typeof insertChannelConfigurationSchema>;

// Additional schemas for API endpoints
export const webhookMessageSchema = z.object({
  sessionId: z.string(),
  content: z.string(),
  sender: z.enum(["user", "ai"]),
  messageType: z.string().optional().default("text"),
  metadata: z.record(z.any()).optional(),
});

export const takeControlSchema = z.object({
  conversationId: z.number(),
  agentId: z.number(),
});

// Widget configuration schema
export const widgetConfigSchema = z.object({
  assistantId: z.number().min(1, "Debe seleccionar un asistente"),
  theme: z.enum(["blue", "green", "orange", "purple", "custom"]).default("blue"),
  customColor: z.string().optional(),
  position: z.enum(["bottom-right", "bottom-left"]).default("bottom-right"),
  size: z.enum(["small", "medium", "large"]).default("medium"),
  welcomeMessage: z.string().min(1, "El mensaje de bienvenida es requerido"),
  isActive: z.boolean().default(true),
  poweredByText: z.string().optional(),
  brandName: z.string().optional(),
  showPoweredBy: z.boolean().default(true),
  assistantSubtext: z.string().default("AI Agent"),
  logoUrl: z.string().optional(),
  headerBackgroundColor: z.string().optional(),
  headerTextColor: z.string().default("#ffffff"),
  enableAudio: z.boolean().default(false),
  enableFileUpload: z.boolean().default(false),
  assistantIconUrl: z.string().optional(),
  enableMessageBuffer: z.boolean().default(false),
  bufferDelaySeconds: z.number().min(3).max(30).default(5),
  enableHumanizedResponses: z.boolean().default(false),
  responseDelaySeconds: z.number().min(1).max(10).default(2),
  maxResponseMessages: z.number().min(1).max(6).default(4),
  // Client permissions
  clientCanEditWelcomeMessage: z.boolean().default(true),
  clientCanEditSubtext: z.boolean().default(true),
  clientCanEditLogo: z.boolean().default(true),
  clientCanEditColors: z.boolean().default(true),
  clientCanEditPosition: z.boolean().default(true),
  clientCanEditSize: z.boolean().default(true),
  clientCanEditHumanizedResponses: z.boolean().default(true),
  clientCanEditFileUpload: z.boolean().default(true),
  clientCanEditAudio: z.boolean().default(true)
});

export type WebhookMessage = z.infer<typeof webhookMessageSchema>;
export type TakeControl = z.infer<typeof takeControlSchema>;
export type WidgetConfig = z.infer<typeof widgetConfigSchema>;