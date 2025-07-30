import { 
  agencies, clients, assistants, widgets, conversations, messages, evolutionWhatsappInstances, socialMediaIntegrations, channelConfigurations,
  type Agency, type Client, type Assistant, type Widget, type Conversation, type Message, 
  type EvolutionWhatsappInstance, type SocialMediaIntegration, type ChannelConfiguration,
  type InsertAgency, type InsertClient, type InsertAssistant, type InsertWidget, 
  type InsertConversation, type InsertMessage, type InsertEvolutionWhatsappInstance, type InsertSocialMediaIntegration, type InsertChannelConfiguration
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, count, or, inArray, isNull, sql, asc } from "drizzle-orm";


interface IStorage {
  // Agency methods
  getAgency(id: number): Promise<Agency | undefined>;
  createAgency(agency: InsertAgency): Promise<Agency>;
  updateAgency(id: number, updates: Partial<Agency>): Promise<Agency>;
  getAgencyStats(agencyId: number): Promise<any>;

  // Client methods
  getClient(id: number): Promise<Client | undefined>;
  createClient(client: InsertClient): Promise<Client>;
  updateClient(id: number, updates: Partial<Client>): Promise<Client>;
  deleteClient(id: number): Promise<void>;
  getClientsByAgency(agencyId: number): Promise<Client[]>;
  getClientStats(clientId: number): Promise<any>;

  // Assistant methods
  getAssistant(id: number): Promise<Assistant | undefined>;
  createAssistant(assistant: InsertAssistant): Promise<Assistant>;
  updateAssistant(id: number, updates: Partial<Assistant>): Promise<Assistant>;
  deleteAssistant(id: number): Promise<void>;
  getAssistantsByClient(clientId: number): Promise<Assistant[]>;
  getAssistantsByAgency(agencyId: number): Promise<any[]>;

  // Conversation methods
  getConversationsByClient(clientId: number): Promise<any[]>;
  getConversationWithMessages(conversationId: number): Promise<any | null>;
  updateConversation(conversationId: number, updates: any): Promise<any>;
  getConversationBySession(sessionId: string): Promise<any | null>;
  createConversation(conversation: any): Promise<any>;
  createMessage(message: any): Promise<any>;

  // Widget methods
  createWidget(widget: InsertWidget & { embedCode: string }): Promise<Widget>;
  getWidget(id: number): Promise<Widget | undefined>;
  getWidgetByAssistant(assistantId: number): Promise<Widget | undefined>;
  updateWidget(id: number, updates: Partial<Widget>): Promise<Widget | null>;

  // Conversation methods
  createConversation(conversation: InsertConversation): Promise<Conversation>;
  getConversationsByAssistant(assistantId: number): Promise<Conversation[]>;
  getConversationBySessionId(assistantId: number, sessionId: string): Promise<Conversation | undefined>;
  takeControlOfConversation(conversationId: number, agentId: number): Promise<Conversation>;

  // Message methods
  createMessage(message: InsertMessage): Promise<Message>;
  getMessagesByConversation(conversationId: number): Promise<Message[]>;
  deleteMessage(messageId: number): Promise<void>;
  getAllConversations(): Promise<Conversation[]>;

  // Evolution WhatsApp methods
  createEvolutionWhatsappInstance(instance: any): Promise<any>;
  getEvolutionWhatsappInstance(assistantId: number): Promise<any | null>;
  updateEvolutionWhatsappInstance(id: number, updates: any): Promise<any>;
  deleteEvolutionWhatsappInstance(id: number): Promise<boolean>;

  // Social Media Integration methods
  createSocialMediaIntegration(integration: InsertSocialMediaIntegration): Promise<SocialMediaIntegration>;
  getSocialMediaIntegrations(assistantId: number): Promise<SocialMediaIntegration[]>;
  getSocialMediaIntegration(platform: string, assistantId: number): Promise<SocialMediaIntegration | undefined>;
  updateSocialMediaIntegration(id: number, updates: Partial<SocialMediaIntegration>): Promise<SocialMediaIntegration>;
  deleteSocialMediaIntegration(id: number): Promise<void>;

  // Channel Configuration methods
  createChannelConfiguration(config: InsertChannelConfiguration): Promise<ChannelConfiguration>;
  getChannelConfiguration(assistantId: number, platform: string): Promise<ChannelConfiguration | undefined>;
  getChannelConfigurations(assistantId: number): Promise<ChannelConfiguration[]>;
  updateChannelConfiguration(id: number, updates: Partial<ChannelConfiguration>): Promise<ChannelConfiguration>;
  deleteChannelConfiguration(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Agency methods
  async getAgency(id: number): Promise<Agency | undefined> {
    const [agency] = await db.select().from(agencies).where(eq(agencies.id, id));
    return agency || undefined;
  }

  async createAgency(agency: InsertAgency): Promise<Agency> {
    const [newAgency] = await db
      .insert(agencies)
      .values(agency)
      .returning();
    return newAgency;
  }

  async updateAgency(id: number, updates: Partial<Agency>): Promise<Agency> {
    const [updatedAgency] = await db
      .update(agencies)
      .set(updates)
      .where(eq(agencies.id, id))
      .returning();

    if (!updatedAgency) {
      throw new Error("Agency not found");
    }

    return updatedAgency;
  }

  async getAgencyStats(agencyId: number): Promise<any> {
    // Mock stats for now - in real app would calculate from database
    return {
      conversationsToday: 145,
      humanInterventions: 12
    };
  }

  // Client methods
  async getClient(id: number): Promise<Client | undefined> {
    const [client] = await db.select().from(clients).where(eq(clients.id, id));
    return client || undefined;
  }

  async createClient(client: InsertClient): Promise<Client> {
    const [newClient] = await db
      .insert(clients)
      .values(client)
      .returning();
    return newClient;
  }

  async updateClient(id: number, updates: Partial<Client>): Promise<Client> {
    const [updatedClient] = await db
      .update(clients)
      .set(updates)
      .where(eq(clients.id, id))
      .returning();
    return updatedClient;
  }

  async getClientsByAgency(agencyId: number): Promise<Client[]> {
    try {
      const clientsData = await db
        .select()
        .from(clients)
        .where(eq(clients.agencyId, agencyId));

      // Get assistants and conversation counts for each client
      const clientsWithData = await Promise.all(
        clientsData.map(async (client) => {
          const clientAssistants = await db
            .select()
            .from(assistants)
            .where(eq(assistants.clientId, client.id));

          console.log(`Client ${client.name} has ${clientAssistants.length} assistants:`, clientAssistants.map(a => a.name));

          // Count conversations for this client's assistants
          let conversationCount = 0;
          if (clientAssistants.length > 0) {
            for (const assistant of clientAssistants) {
              const convCounts = await db
                .select({ count: count() })
                .from(conversations)
                .where(eq(conversations.assistantId, assistant.id));
              conversationCount += convCounts[0]?.count || 0;
            }
          }

          return {
            ...client,
            assistants: clientAssistants,
            conversationCount
          };
        })
      );

      console.log('Final clients with assistants:', clientsWithData.map(c => ({
        name: c.name,
        assistantCount: c.assistants.length,
        assistants: c.assistants.map(a => a.name)
      })));

      return clientsWithData;
    } catch (error) {
      console.error('Error in getClientsByAgency:', error);
      throw error;
    }
  }

  async deleteClient(id: number): Promise<void> {
    try {
      // First, get all assistants for this client
      const clientAssistants = await db
        .select()
        .from(assistants)
        .where(eq(assistants.clientId, id));

      // Delete all related data for each assistant
      for (const assistant of clientAssistants) {
        // Delete widgets
        await db.delete(widgets).where(eq(widgets.assistantId, assistant.id));

        // Get conversations for this assistant
        const assistantConversations = await db
          .select()
          .from(conversations)
          .where(eq(conversations.assistantId, assistant.id));

        // Delete messages for each conversation
        for (const conversation of assistantConversations) {
          await db.delete(messages).where(eq(messages.conversationId, conversation.id));
        }

        // Delete conversations
        await db.delete(conversations).where(eq(conversations.assistantId, assistant.id));
      }

      // Delete all assistants for this client
      await db.delete(assistants).where(eq(assistants.clientId, id));

      // Finally, delete the client
      await db.delete(clients).where(eq(clients.id, id));
    } catch (error) {
      console.error('Error deleting client:', error);
      throw error;
    }
  }

  async getClientStats(clientId: number) {
    const assistants = await this.getAssistantsByClient(clientId);
    const assistantIds = assistants.map(a => a.id);

    if (assistantIds.length === 0) {
      return {
        totalConversations: 0,
        totalMessages: 0,
        activeConversations: 0,
        humanTakeovers: 0
      };
    }

    const totalConversations = await db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(conversations)
      .where(inArray(conversations.assistantId, assistantIds));

    const totalMessages = await db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(inArray(conversations.assistantId, assistantIds));

    const activeConversations = await db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(conversations)
      .where(and(
        inArray(conversations.assistantId, assistantIds),
        eq(conversations.status, 'active')
      ));

    const humanTakeovers = await db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(conversations)
      .where(and(
        inArray(conversations.assistantId, assistantIds),
        eq(conversations.isHumanTaken, true)
      ));

    return {
      totalConversations: totalConversations[0]?.count || 0,
      totalMessages: totalMessages[0]?.count || 0,
      activeConversations: activeConversations[0]?.count || 0,
      humanTakeovers: humanTakeovers[0]?.count || 0
    };
  }

  // Evolution WhatsApp Integration methods
  async createEvolutionWhatsappInstance(data: any) {
    const [instance] = await db
      .insert(evolutionWhatsappInstances)
      .values({
        assistantId: data.assistantId,
        instanceName: data.instanceName,
        instanceId: data.instanceId,
        apiKey: data.apiKey,
        evolutionApiUrl: data.evolutionApiUrl,
        // WhatsApp Business API fields
        accessToken: data.accessToken,
        wabaId: data.wabaId,
        phoneNumberId: data.phoneNumberId,
        businessDisplayName: data.businessDisplayName,
        // Common fields
        phoneNumber: data.phoneNumber || '',
        displayName: data.displayName,
        qrCode: data.qrCode,
        connectionStatus: data.connectionStatus || 'disconnected',
        webhookUrl: data.webhookUrl,
        webhookToken: data.webhookToken || '',
        integrationType: data.integrationType || 'evolution-api',
        lastConnectionAt: data.lastConnectionAt
      })
      .returning();

    return instance;
  }

  async getEvolutionWhatsappInstance(assistantId: number) {
    const [instance] = await db
      .select()
      .from(evolutionWhatsappInstances)
      .where(eq(evolutionWhatsappInstances.assistantId, assistantId))
      .limit(1);

    if (!instance) return null;

    return {
      id: instance.id,
      assistantId: instance.assistantId,
      instanceName: instance.instanceName,
      instanceId: instance.instanceId,
      evolutionApiUrl: instance.evolutionApiUrl,
      apiKey: instance.apiKey,
      // WhatsApp Business API fields
      accessToken: instance.accessToken,
      wabaId: instance.wabaId,
      phoneNumberId: instance.phoneNumberId,
      businessDisplayName: instance.businessDisplayName,
      // Common fields
      phoneNumber: instance.phoneNumber,
      displayName: instance.displayName,
      qrCode: instance.qrCode,
      connectionStatus: instance.connectionStatus,
      webhookUrl: instance.webhookUrl,
      webhookToken: instance.webhookToken,
      integrationType: instance.integrationType,
      isActive: instance.isActive,
      lastConnectionAt: instance.lastConnectionAt,
      createdAt: instance.createdAt
    };
  }

  async updateEvolutionWhatsappInstance(instanceId: number, data: any) {
    const updateData: any = {
      updatedAt: new Date()
    };

    if (data.instanceName) updateData.instanceName = data.instanceName;
    if (data.instanceId) updateData.instanceId = data.instanceId;
    if (data.apiKey) updateData.apiKey = data.apiKey;
    if (data.evolutionApiUrl) updateData.evolutionApiUrl = data.evolutionApiUrl;
    if (data.phoneNumber) updateData.phoneNumber = data.phoneNumber;
    if (data.displayName) updateData.displayName = data.displayName;
    if (data.qrCode) updateData.qrCode = data.qrCode;
    if (data.connectionStatus) updateData.connectionStatus = data.connectionStatus;
    if (data.webhookUrl) updateData.webhookUrl = data.webhookUrl;
    if (data.webhookToken) updateData.webhookToken = data.webhookToken;
    if (data.lastConnectionAt) updateData.lastConnectionAt = data.lastConnectionAt;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    const [updated] = await db
      .update(evolutionWhatsappInstances)
      .set(updateData)
      .where(eq(evolutionWhatsappInstances.id, instanceId))
      .returning();

    return this.getEvolutionWhatsappInstance(updated.assistantId);
  }

  async deleteEvolutionWhatsappInstance(instanceId: number) {
    await db
      .delete(evolutionWhatsappInstances)
      .where(eq(evolutionWhatsappInstances.id, instanceId));

    return true;
  }

  // Assistant methods
  async getAssistant(id: number): Promise<Assistant | undefined> {
    const [assistant] = await db.select().from(assistants).where(eq(assistants.id, id));
    return assistant || undefined;
  }

  async createAssistant(assistant: InsertAssistant): Promise<Assistant> {
    const [newAssistant] = await db
      .insert(assistants)
      .values(assistant)
      .returning();
    return newAssistant;
  }

  async updateAssistant(id: number, updates: Partial<Assistant>): Promise<Assistant> {
    const [updatedAssistant] = await db
      .update(assistants)
      .set(updates)
      .where(eq(assistants.id, id))
      .returning();
    return updatedAssistant;
  }

  async deleteAssistant(id: number): Promise<void> {
    try {
      // Delete widgets for this assistant
      await db.delete(widgets).where(eq(widgets.assistantId, id));

      // Get conversations for this assistant
      const assistantConversations = await db
        .select()
        .from(conversations)
        .where(eq(conversations.assistantId, id));

      // Delete messages for each conversation
      for (const conversation of assistantConversations) {
        await db.delete(messages).where(eq(messages.conversationId, conversation.id));
      }

      // Delete conversations
      await db.delete(conversations).where(eq(conversations.assistantId, id));

      // Finally, delete the assistant
      await db.delete(assistants).where(eq(assistants.id, id));
    } catch (error) {
      console.error('Error deleting assistant:', error);
      throw error;
    }
  }

  async getAssistantsByClient(clientId: number): Promise<Assistant[]> {
    return await db
      .select()
      .from(assistants)
      .where(eq(assistants.clientId, clientId));
  }

  async getAssistantsByAgency(agencyId: number): Promise<any[]> {
    console.log('Getting assistants for agency', agencyId);

    // Get all clients for this agency
    const agencyClients = await db
      .select()
      .from(clients)
      .where(eq(clients.agencyId, agencyId));

    console.log('Agency clients:', agencyClients);

    const clientIds = agencyClients.map(client => client.id);
    console.log('Client IDs:', clientIds);

    // Get all assistants for these clients OR assistants without client assignment
    const agencyAssistants = await db
      .select()
      .from(assistants)
      .where(
        clientIds.length > 0 
          ? or(
              inArray(assistants.clientId, clientIds),
              isNull(assistants.clientId)
            )
          : isNull(assistants.clientId)
      );

    console.log('Found assistants:', agencyAssistants);

    // Get conversation counts for each assistant
    const assistantsWithCounts = await Promise.all(
      agencyAssistants.map(async (assistant: any) => {
        const conversationCount = await db
          .select({ count: sql<number>`count(*)` })
          .from(conversations)
          .where(eq(conversations.assistantId, assistant.id));

        return {
          ...assistant,
          conversationCount: conversationCount[0]?.count || 0
        };
      })
    );

    console.log('Found assistants with details:', assistantsWithCounts);

    return assistantsWithCounts;
  }

  async getConversationsByClient(clientId: number): Promise<any[]> {
    // Get all assistants for this client
    const clientAssistants = await db.select()
      .from(assistants)
      .where(eq(assistants.clientId, clientId));

    if (clientAssistants.length === 0) {
      return [];
    }

    const assistantIds = clientAssistants.map((a: any) => a.id);

    // Get conversations with assistant names and message counts
    const conversationsData = await db
      .select({
        id: conversations.id,
        sessionId: conversations.sessionId,
        status: conversations.status,
        isHumanTaken: conversations.isHumanTaken,
        startedAt: conversations.startedAt,
        endedAt: conversations.endedAt,
        assistantName: assistants.name,
        assistantId: assistants.id
      })
      .from(conversations)
      .leftJoin(assistants, eq(conversations.assistantId, assistants.id))
      .where(inArray(conversations.assistantId, assistantIds))
      .orderBy(desc(conversations.startedAt));

    // Get message counts and actual messages for each conversation
    const conversationsWithMessages = await Promise.all(
      conversationsData.map(async (conv: any) => {
        // Get actual messages for this conversation
        const conversationMessages = await db
          .select()
          .from(messages)
          .where(eq(messages.conversationId, conv.id))
          .orderBy(asc(messages.timestamp));

        return {
          ...conv,
          messageCount: conversationMessages.length,
          messages: conversationMessages
        };
      })
    );

    return conversationsWithMessages;
  }

  async getConversationWithMessages(conversationId: number): Promise<any | null> {
    // Get conversation details
    const conversationData = await db
      .select({
        id: conversations.id,
        sessionId: conversations.sessionId,
        status: conversations.status,
        isHumanTaken: conversations.isHumanTaken,
        startedAt: conversations.startedAt,
        endedAt: conversations.endedAt,
        assistantName: assistants.name,
        assistantId: assistants.id
      })
      .from(conversations)
      .leftJoin(assistants, eq(conversations.assistantId, assistants.id))
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (conversationData.length === 0) {
      return null;
    }

    // Get messages for this conversation
    const conversationMessages = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.timestamp));

    return {
      ...conversationData[0],
      messages: conversationMessages
    };
  }

  async updateConversation(conversationId: number, updates: any): Promise<any> {
    const updatedConversations = await db
      .update(conversations)
      .set({
        status: updates.status,
        isHumanTaken: updates.status === 'human',
        ...(updates.humanAgent && { humanAgentId: 1 }) // Assuming agency ID 1
      })
      .where(eq(conversations.id, conversationId))
      .returning();

    return updatedConversations[0];
  }

  async getConversationBySession(sessionId: string): Promise<any | null> {
    const result = await db
      .select()
      .from(conversations)
      .where(eq(conversations.sessionId, sessionId))
      .limit(1);

    return result[0] || null;
  }



  // Widget methods
  async createWidget(widget: InsertWidget & { embedCode: string }): Promise<Widget> {
    console.log('Creating widget in storage:', widget);

    // Extraer campos específicos de configuration si están presentes
    const configData = widget.configuration as any;
    const insertData = {
      ...widget,
      configuration: widget.configuration ? JSON.stringify(widget.configuration) : undefined
    };

    // Si hay datos de configuración, extraer los campos específicos para las columnas de la base de datos
    if (configData) {
      if (configData.enableHumanizedResponses !== undefined) {
        insertData.enableHumanizedResponses = configData.enableHumanizedResponses;
      }
      if (configData.responseDelaySeconds !== undefined) {
        insertData.responseDelaySeconds = configData.responseDelaySeconds;
      }
      if (configData.maxResponseMessages !== undefined) {
        insertData.maxResponseMessages = configData.maxResponseMessages;
      }
    }

    const [newWidget] = await db
      .insert(widgets)
      .values(insertData)
      .returning();
    return newWidget;
  }

  async getWidget(id: number): Promise<Widget | undefined> {
    const [widget] = await db.select().from(widgets).where(eq(widgets.id, id));
    return widget || undefined;
  }

  async getWidgetByAssistant(assistantId: number): Promise<Widget | undefined> {
    const [widget] = await db
      .select()
      .from(widgets)
      .where(eq(widgets.assistantId, assistantId));
    return widget || undefined;
  }

  async updateWidget(id: number, updates: Partial<Widget>): Promise<Widget | null> {
    console.log('Updating widget in storage:', id, updates);

    const [updated] = await db
      .update(widgets)
      .set(updates)
      .where(eq(widgets.id, id))
      .returning();

    return updated || null;
  }

  // Conversation methods
  async createConversation(conversation: InsertConversation): Promise<Conversation> {
    const [newConversation] = await db
      .insert(conversations)
      .values(conversation)
      .returning();
    return newConversation;
  }

  async getConversationsByAssistant(assistantId: number): Promise<Conversation[]> {
    return await db
      .select()
      .from(conversations)
      .where(eq(conversations.assistantId, assistantId))
      .orderBy(desc(conversations.startedAt));
  }

  async getConversationBySessionId(assistantId: number, sessionId: string): Promise<Conversation | undefined> {
    const [conversation] = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.assistantId, assistantId),
          eq(conversations.sessionId, sessionId)
        )
      );
    return conversation || undefined;
  }

  async takeControlOfConversation(conversationId: number, agentId: number): Promise<Conversation> {
    const [updatedConversation] = await db
      .update(conversations)
      .set({
        isHumanTaken: true,
        humanAgentId: agentId,
        status: 'human'
      })
      .where(eq(conversations.id, conversationId))
      .returning();
    return updatedConversation;
  }

  async releaseConversation(conversationId: number): Promise<Conversation> {
    const [updatedConversation] = await db
      .update(conversations)
      .set({
        isHumanTaken: false,
        humanAgentId: null,
        status: 'active'
      })
      .where(eq(conversations.id, conversationId))
      .returning();
    return updatedConversation;
  }

  // Message methods
  async createMessage(message: InsertMessage): Promise<Message> {
    const [newMessage] = await db
      .insert(messages)
      .values(message)
      .returning();
    return newMessage;
  }

  async getMessagesByConversation(conversationId: number): Promise<Message[]> {
    return await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.timestamp);
  }

  async deleteMessage(messageId: number): Promise<void> {
    await db
      .delete(messages)
      .where(eq(messages.id, messageId));
  }

  async getAllConversations(): Promise<Conversation[]> {
    return await db
      .select()
      .from(conversations)
      .orderBy(desc(conversations.startedAt));
  }



  // Social Media Integration methods
  async createSocialMediaIntegration(integration: InsertSocialMediaIntegration): Promise<SocialMediaIntegration> {
    const [newIntegration] = await db
      .insert(socialMediaIntegrations)
      .values(integration)
      .returning();
    return newIntegration;
  }

  async getSocialMediaIntegrations(assistantId: number): Promise<SocialMediaIntegration[]> {
    return await db
      .select()
      .from(socialMediaIntegrations)
      .where(eq(socialMediaIntegrations.assistantId, assistantId))
      .orderBy(desc(socialMediaIntegrations.createdAt));
  }

  async getSocialMediaIntegration(platform: string, assistantId: number): Promise<SocialMediaIntegration | undefined> {
    const [integration] = await db
      .select()
      .from(socialMediaIntegrations)
      .where(and(
        eq(socialMediaIntegrations.platform, platform),
        eq(socialMediaIntegrations.assistantId, assistantId)
      ));
    return integration || undefined;
  }

  async updateSocialMediaIntegration(id: number, updates: Partial<SocialMediaIntegration>): Promise<SocialMediaIntegration> {
    const [updatedIntegration] = await db
      .update(socialMediaIntegrations)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(socialMediaIntegrations.id, id))
      .returning();
    return updatedIntegration;
  }

  async deleteSocialMediaIntegration(id: number): Promise<void> {
    await db
      .delete(socialMediaIntegrations)
      .where(eq(socialMediaIntegrations.id, id));
  }

  // Channel Configuration methods
  async createChannelConfiguration(config: InsertChannelConfiguration): Promise<ChannelConfiguration> {
    const [newConfig] = await db
      .insert(channelConfigurations)
      .values(config)
      .returning();
    return newConfig;
  }

  async getChannelConfiguration(assistantId: number, platform: string): Promise<ChannelConfiguration | undefined> {
    const [config] = await db
      .select()
      .from(channelConfigurations)
      .where(and(
        eq(channelConfigurations.assistantId, assistantId),
        eq(channelConfigurations.platform, platform)
      ));
    return config || undefined;
  }

  async getChannelConfigurations(assistantId: number): Promise<ChannelConfiguration[]> {
    return await db
      .select()
      .from(channelConfigurations)
      .where(eq(channelConfigurations.assistantId, assistantId))
      .orderBy(asc(channelConfigurations.platform));
  }

  async updateChannelConfiguration(id: number, updates: Partial<ChannelConfiguration>): Promise<ChannelConfiguration> {
    const [updatedConfig] = await db
      .update(channelConfigurations)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(channelConfigurations.id, id))
      .returning();
    return updatedConfig;
  }

  async deleteChannelConfiguration(id: number): Promise<void> {
    await db
      .delete(channelConfigurations)
      .where(eq(channelConfigurations.id, id));
  }
}

export const storage = new DatabaseStorage();