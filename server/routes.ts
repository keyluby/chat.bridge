import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { n8nService, N8NService } from "./n8nService";
import { db } from "./db";
import { 
  agencies, clients, assistants, widgets, conversations, messages, evolutionWhatsappInstances, socialMediaIntegrations, channelConfigurations,
  type Agency, type Client, type Assistant, type Widget, type Conversation, type Message,
  type EvolutionWhatsappInstance, type SocialMediaIntegration, type ChannelConfiguration
} from "@shared/schema";
import { eq, desc, and, count, isNull, inArray } from "drizzle-orm";
import { z } from "zod";
import { 
  insertAgencySchema, 
  insertClientSchema, 
  insertAssistantSchema, 
  insertWidgetSchema,
  insertConversationSchema,
  insertMessageSchema,
  webhookMessageSchema,
  takeControlSchema,
  widgetConfigSchema,
  type WidgetConfig 
} from "@shared/schema";
import crypto from "crypto";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import express from "express";
import { analyzeImage, transcribeAudio, analyzeDocument, splitResponseIntoHumanMessages } from "./ai-services";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper function to extract workflow ID from webhook URL
function extractWorkflowIdFromWebhook(webhookUrl: string): string | null {
  try {
    const url = new URL(webhookUrl);
    const pathParts = url.pathname.split('/');
    const webhookIndex = pathParts.findIndex(part => part === 'webhook');

    if (webhookIndex !== -1 && pathParts[webhookIndex + 1]) {
      return pathParts[webhookIndex + 1];
    }

    return null;
  } catch (error) {
    console.error('Error extracting workflow ID from webhook URL:', error);
    return null;
  }
}

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

interface WebSocketWithMetadata extends WebSocket {
  conversationId?: number;
  agencyId?: number;
  sessionId?: string;
  clientId?: number;
}

// Configure multer for file uploads
const storageConfig = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storageConfig,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit for multimedia files
  },
  fileFilter: (req, file, cb) => {
    // Allow images, audio, and documents
    if (file.mimetype.startsWith('image/') || 
        file.mimetype.startsWith('audio/') ||
        file.mimetype === 'application/pdf' ||
        file.mimetype === 'text/plain' ||
        file.mimetype === 'application/msword' ||
        file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      cb(null, true);
    } else {
      cb(new Error('File type not supported'));
    }
  }
});

// Memory storage for file processing (temporary)
const memoryStorage = multer.memoryStorage();
const uploadMemory = multer({ 
  storage: memoryStorage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);
  
  // Add a test route to verify API routing
  app.get('/api/test', (req, res) => {
    res.json({ status: 'API working', timestamp: new Date().toISOString() });
  });

  // Social Media Integration APIs (moved to top to avoid Vite conflicts)
  // Instagram Direct Integration APIs
  app.get('/api/assistants/:assistantId/integrations/instagram-direct', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const integration = await storage.getSocialMediaIntegration('instagram_direct', assistantId);
      
      if (!integration) {
        return res.status(404).json({ message: "No Instagram Direct integration found" });
      }
      
      res.json(integration);
    } catch (error) {
      console.error('Error fetching Instagram Direct integration:', error);
      res.status(500).json({ message: "Error fetching integration" });
    }
  });

  app.post('/api/assistants/:assistantId/integrations/instagram-direct', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const { instagramAccountId, username, name, accessToken, platformAccountId, configuration } = req.body;

      // Configure Instagram webhook
      const frontendUrl = process.env.FRONTEND_URL || 'https://your-domain.com';
      const webhookUrl = frontendUrl + '/api/webhook/instagram-direct/' + assistantId;

      try {
        // Subscribe to Instagram webhook events
        const igApiUrl = 'https://graph.facebook.com/v18.0/' + instagramAccountId + '/subscribed_apps';
        const subscribeResponse = await fetch(igApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscribed_fields: 'messages',
            access_token: accessToken
          })
        });

        const subscribeData = await subscribeResponse.json();
        if (subscribeData.error) {
          throw new Error('Instagram API Error: ' + subscribeData.error.message);
        }

        console.log('✅ Instagram Direct webhook subscribed for account:', instagramAccountId);
      } catch (error) {
        console.error('⚠️ Instagram webhook subscription failed:', error);
        // Continue anyway as webhook might already be configured
      }

      const integration = await storage.createSocialMediaIntegration({
        assistantId,
        platform: 'instagram_direct',
        platformAccountId,
        accessToken,
        configuration: {
          ...configuration,
          instagramAccountId,
          username,
          name,
          webhookUrl
        },
        isActive: true,
        status: 'active'
      });

      res.json({ ...integration, username, name });
    } catch (error) {
      console.error('Error creating Instagram Direct integration:', error);
      res.status(500).json({ message: "Error creating integration" });
    }
  });

  app.delete('/api/assistants/:assistantId/integrations/instagram-direct', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const integration = await storage.getSocialMediaIntegration('instagram_direct', assistantId);
      
      if (integration) {
        try {
          // Unsubscribe from webhook
          const config = integration.configuration as any;
          const unsubscribeUrl = 'https://graph.facebook.com/v18.0/' + config.instagramAccountId + '/subscribed_apps';
          await fetch(unsubscribeUrl, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              access_token: integration.accessToken
            })
          });
        } catch (error) {
          console.log('⚠️ Instagram webhook unsubscribe failed:', error);
        }

        await storage.deleteSocialMediaIntegration(integration.id);
      }

      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting Instagram Direct integration:', error);
      res.status(500).json({ message: "Error deleting integration" });
    }
  });

  // Facebook Messenger Integration APIs
  app.get('/api/assistants/:assistantId/integrations/facebook-messenger', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const integration = await storage.getSocialMediaIntegration('facebook_messenger', assistantId);
      
      if (!integration) {
        return res.status(404).json({ message: "No Facebook Messenger integration found" });
      }
      
      res.json(integration);
    } catch (error) {
      console.error('Error fetching Facebook Messenger integration:', error);
      res.status(500).json({ message: "Error fetching integration" });
    }
  });

  app.post('/api/assistants/:assistantId/integrations/facebook-messenger', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const { pageId, pageName, accessToken, platformAccountId, configuration } = req.body;

      // Get the current domain for webhook URL
      const baseUrl = req.headers.host?.includes('replit.dev') 
        ? `https://${req.headers.host}` 
        : (process.env.FRONTEND_URL || `${req.protocol}://${req.headers.host}`);
      
      const webhookUrl = `${baseUrl}/api/webhook/facebook-messenger/${assistantId}`;
      
      console.log('🔧 Setting up Facebook webhook for:', {
        pageId,
        pageName,
        webhookUrl: webhookUrl.substring(0, 50) + '...',
        assistantId
      });

      // First, verify the access token and page access
      try {
        const pageInfoResponse = await fetch(`https://graph.facebook.com/v18.0/${pageId}?fields=name,access_token&access_token=${accessToken}`);
        const pageInfo = await pageInfoResponse.json();
        
        if (pageInfo.error) {
          throw new Error(`Facebook API Error: ${pageInfo.error.message}`);
        }
        
        console.log('✅ Page verification successful:', pageInfo.name);
      } catch (verifyError) {
        console.error('❌ Page verification failed:', verifyError);
        return res.status(400).json({ 
          message: `Error al verificar la página de Facebook: ${verifyError instanceof Error ? verifyError.message : 'Error desconocido'}` 
        });
      }

      // Try to subscribe to webhook events (non-blocking)
      try {
        const subscribeUrl = `https://graph.facebook.com/v18.0/${pageId}/subscribed_apps`;
        const subscribeResponse = await fetch(subscribeUrl, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`
          },
          body: JSON.stringify({
            subscribed_fields: 'messages,messaging_postbacks,messaging_optins,message_deliveries,message_reads',
            access_token: accessToken
          })
        });

        const subscribeData = await subscribeResponse.json();
        if (subscribeData.success) {
          console.log('✅ Facebook Messenger webhook subscribed for page:', pageId);
        } else if (subscribeData.error) {
          console.warn('⚠️ Facebook webhook subscription warning:', subscribeData.error.message);
          // Continue anyway - the integration can still work
        }
      } catch (webhookError) {
        console.warn('⚠️ Facebook webhook subscription failed (non-critical):', webhookError);
        // Continue anyway as webhook might already be configured or will be configured later
      }

      // Create the integration
      const integration = await storage.createSocialMediaIntegration({
        assistantId,
        platform: 'facebook_messenger',
        platformAccountId: pageId,
        accessToken,
        configuration: {
          ...configuration,
          pageId,
          pageName,
          webhookUrl,
          verifyToken: configuration?.verifyToken || `verify_${assistantId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          configuredAt: new Date().toISOString()
        },
        isActive: true,
        status: 'active'
      });

      console.log('✅ Facebook Messenger integration created successfully');

      res.json({ 
        ...integration, 
        pageId, 
        pageName,
        webhookUrl,
        message: 'Integración configurada exitosamente'
      });
    } catch (error) {
      console.error('❌ Error creating Facebook Messenger integration:', error);
      res.status(500).json({ 
        message: "Error al crear la integración con Facebook Messenger",
        details: error instanceof Error ? error.message : 'Error desconocido'
      });
    }
  });

  app.delete('/api/assistants/:assistantId/integrations/facebook-messenger', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const integration = await storage.getSocialMediaIntegration('facebook_messenger', assistantId);
      
      if (integration) {
        try {
          // Unsubscribe from webhook
          const unsubscribeUrl = 'https://graph.facebook.com/v18.0/' + integration.pageId + '/subscribed_apps';
          await fetch(unsubscribeUrl, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              access_token: integration.accessToken
            })
          });
        } catch (error) {
          console.log('⚠️ Facebook webhook unsubscribe failed:', error);
        }

        await storage.deleteSocialMediaIntegration(integration.id);
      }

      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting Facebook Messenger integration:', error);
      res.status(500).json({ message: "Error deleting integration" });
    }
  });

  // Channel Configuration APIs - Configuraciones específicas por canal
  app.get('/api/assistants/:assistantId/channel-configurations', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const configurations = await storage.getChannelConfigurations(assistantId);
      res.json(configurations);
    } catch (error) {
      console.error('Error fetching channel configurations:', error);
      res.status(500).json({ message: "Error fetching channel configurations" });
    }
  });

  app.get('/api/assistants/:assistantId/channel-configurations/:platform', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const platform = req.params.platform;
      const configuration = await storage.getChannelConfiguration(assistantId, platform);
      
      if (!configuration) {
        // Return default configuration for the platform
        const defaultConfig = {
          assistantId,
          platform,
          enableHumanizedResponses: platform === 'whatsapp' ? true : false,
          responseDelaySeconds: platform === 'whatsapp' ? 2 : 1,
          maxResponseMessages: platform === 'whatsapp' ? 4 : 2,
          enableMessageBuffer: platform === 'whatsapp' ? true : false,
          bufferDelaySeconds: 5,
          enableAudioTranscription: platform === 'whatsapp' || platform === 'web_widget',
          enableImageAnalysis: true,
          enableDocumentProcessing: platform === 'whatsapp' || platform === 'web_widget',
          enableLocationHandling: platform === 'whatsapp',
          isActive: true
        };
        return res.json(defaultConfig);
      }
      
      res.json(configuration);
    } catch (error) {
      console.error('Error fetching channel configuration:', error);
      res.status(500).json({ message: "Error fetching channel configuration" });
    }
  });

  app.post('/api/assistants/:assistantId/channel-configurations', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const configData = { ...req.body, assistantId };
      
      // Check if configuration already exists for this platform
      const existingConfig = await storage.getChannelConfiguration(assistantId, configData.platform);
      
      if (existingConfig) {
        // Update existing configuration
        const updatedConfig = await storage.updateChannelConfiguration(existingConfig.id, configData);
        res.json(updatedConfig);
      } else {
        // Create new configuration
        const newConfig = await storage.createChannelConfiguration(configData);
        res.json(newConfig);
      }
    } catch (error) {
      console.error('Error saving channel configuration:', error);
      res.status(500).json({ message: "Error saving channel configuration" });
    }
  });

  app.put('/api/assistants/:assistantId/channel-configurations/:id', async (req, res) => {
    try {
      const configId = parseInt(req.params.id);
      const updatedConfig = await storage.updateChannelConfiguration(configId, req.body);
      res.json(updatedConfig);
    } catch (error) {
      console.error('Error updating channel configuration:', error);
      res.status(500).json({ message: "Error updating channel configuration" });
    }
  });

  app.delete('/api/assistants/:assistantId/channel-configurations/:id', async (req, res) => {
    try {
      const configId = parseInt(req.params.id);
      await storage.deleteChannelConfiguration(configId);
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting channel configuration:', error);
      res.status(500).json({ message: "Error deleting channel configuration" });
    }
  });

  // WebSocket server for real-time messaging
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  const activeConnections = new Map<number, Set<WebSocketWithMetadata>>();

  wss.on('connection', (ws: WebSocketWithMetadata, request) => {
    console.log('WebSocket connection established');

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === 'join_conversation') {
          ws.conversationId = message.conversationId;
          ws.agencyId = message.agencyId;
          ws.sessionId = message.sessionId; // Store sessionId for widget connections
          (ws as any).clientType = message.clientType || 'widget'; // Default to widget if not specified

          if (!activeConnections.has(message.conversationId)) {
            activeConnections.set(message.conversationId, new Set());
          }
          activeConnections.get(message.conversationId)?.add(ws);

          console.log(`📡 ${(ws as any).clientType} connected to conversation ${message.conversationId}`);
        } else if (message.type === 'join_client') {
          // Join all conversations for a client (dashboard connection)
          ws.clientId = message.clientId;
          (ws as any).clientType = message.clientType || 'dashboard';

          console.log(`📡 ${(ws as any).clientType} connected for client ${message.clientId}`);
        } else if (message.type === 'join_session') {
          // Handle widget connections that only have sessionId
          ws.sessionId = message.sessionId;
          (ws as any).clientType = 'widget';

          // Try to find existing conversation for this session
          try {
            const conversations = await storage.getAllConversations();
            const conversation = conversations.find((c: any) => c.sessionId === message.sessionId);
            if (conversation) {
              ws.conversationId = conversation.id;
              if (!activeConnections.has(conversation.id)) {
                activeConnections.set(conversation.id, new Set());
              }
              activeConnections.get(conversation.id)?.add(ws);
              console.log(`📡 Widget connected to conversation ${conversation.id} via session ${message.sessionId}`);
            }
          } catch (error) {
            console.log('Could not find conversation for session:', message.sessionId);
          }
        }

        if (message.type === 'human_message' && ws.conversationId) {
          const newMessage = await storage.createMessage({
            conversationId: ws.conversationId,
            content: message.content,
            sender: 'human',
            messageType: 'text'
          });

          // Broadcast to all connected clients for this conversation
          const connections = activeConnections.get(ws.conversationId);
          if (connections) {
            connections.forEach(client => {
              if (client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({
                  type: 'new_message',
                  message: newMessage
                }));
              }
            });
          }
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
      }
    });

    ws.on('close', () => {
      if (ws.conversationId) {
        const connections = activeConnections.get(ws.conversationId);
        if (connections) {
          connections.delete(ws);
          if (connections.size === 0) {
            activeConnections.delete(ws.conversationId);
          }
        }
      }
    });
  });

  function broadcastToConversation(conversationId: number, data: any, targetClientType?: string) {
    console.log(`🔊 Broadcasting to conversation ${conversationId}:`, data.type, targetClientType || 'all');

    // Broadcast to specific conversation connections
    const connections = activeConnections.get(conversationId);
    if (connections) {
      let sentToConnections = 0;
      connections.forEach((client: any) => {
        if (client.readyState === WebSocket.OPEN) {
          // If targetClientType is specified, only send to that type
          if (!targetClientType || client.clientType === targetClientType) {
            client.send(JSON.stringify(data));
            sentToConnections++;
          }
        }
      });
      console.log(`📡 Sent to ${sentToConnections} conversation-specific connections`);
    }

    // Also broadcast to all client dashboard connections - CRITICAL for dashboard updates
    if (data.conversationId || data.sessionId) {
      let sentToDashboard = 0;
      wss.clients.forEach((client: any) => {
        if (client.readyState === WebSocket.OPEN && 
            client.clientType === 'dashboard' && 
            client.clientId) {
          client.send(JSON.stringify(data));
          sentToDashboard++;
        }
      });
      console.log(`📊 Sent to ${sentToDashboard} dashboard connections`);
    }
  }

  // Agency routes
  app.patch("/api/agencies/:id", async (req, res) => {
    try {
      const agencyId = parseInt(req.params.id);
      const updates = req.body;

      console.log('Updating agency:', agencyId, 'with data:', updates);

      // Update agency in database
      const [updatedAgency] = await db
        .update(agencies)
        .set({
          ...updates,
          updatedAt: new Date()
        })
        .where(eq(agencies.id, agencyId))
        .returning();

      if (!updatedAgency) {
        return res.status(404).json({ message: "Agency not found" });
      }

      res.json(updatedAgency);
    } catch (error) {
      console.error('Error updating agency:', error);
      res.status(500).json({ message: 'Failed to update agency', error: error instanceof Error ? error.message : error });
    }
  });

  // Agency routes
  app.post("/api/agencies", async (req, res) => {
    try {
      const data = insertAgencySchema.parse(req.body);
      const agency = await storage.createAgency(data);
      res.json(agency);
    } catch (error) {
      res.status(400).json({ message: "Invalid agency data", error });
    }
  });

  app.get("/api/agencies/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const agency = await storage.getAgency(id);
      if (!agency) {
        return res.status(404).json({ message: "Agency not found" });
      }
      res.json(agency);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch agency", error });
    }
  });

  // Client routes
  app.post("/api/clients", async (req, res) => {
    try {
      const data = insertClientSchema.parse(req.body);
      const client = await storage.createClient(data);
      res.json(client);
    } catch (error) {
      res.status(400).json({ message: "Invalid client data", error });
    }
  });

  app.get("/api/agencies/:agencyId/clients", async (req, res) => {
    try {
      const agencyId = parseInt(req.params.agencyId);
      const clients = await storage.getClientsByAgency(agencyId);
      res.json(clients);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch clients", error });
    }
  });

  // Assistant routes
  app.post("/api/assistants", async (req, res) => {
    try {
      console.log('Creating assistant with data:', req.body);
      const data = insertAssistantSchema.parse(req.body);
      const assistant = await storage.createAssistant(data);
      res.json(assistant);
    } catch (error) {
      console.error('Error creating assistant:', error);
      res.status(400).json({ message: "Invalid assistant data", error: error instanceof Error ? error.message : error });
    }
  });

  // Get single client
  app.get('/api/clients/:id', async (req, res) => {
    try {
      const clientId = parseInt(req.params.id);
      const client = await storage.getClient(clientId);
      if (!client) {
        return res.status(404).json({ message: 'Client not found' });
      }
      res.json(client);
    } catch (error) {
      console.error('Error fetching client:', error);
      res.status(500).json({ message: 'Failed to fetch client' });
    }
  });

  // Update client
  app.patch('/api/clients/:id', async (req, res) => {
    try {
      const clientId = parseInt(req.params.id);

      // Validate the update data using a partial schema
      const updateSchema = insertClientSchema.partial().omit({ agencyId: true });
      const updates = updateSchema.parse(req.body);

      const client = await storage.updateClient(clientId, updates);
      res.json(client);
    } catch (error) {
      console.error('Error updating client:', error);
      res.status(500).json({ message: 'Failed to update client' });
    }
  });

  // Delete client
  app.delete('/api/clients/:id', async (req, res) => {
    try {
      const clientId = parseInt(req.params.id);
      await storage.deleteClient(clientId);
      res.json({ success: true, message: 'Client deleted successfully' });
    } catch (error) {
      console.error('Error deleting client:', error);
      res.status(500).json({ message: 'Failed to delete client' });
    }
  });

  app.get("/api/clients/:clientId/assistants", async (req, res) => {
    try {
      const clientId = parseInt(req.params.clientId);
      const assistants = await storage.getAssistantsByClient(clientId);
      res.json(assistants);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch assistants", error });
    }
  });

  // Get all assistants for an agency
  app.get("/api/agencies/:agencyId/assistants", async (req, res) => {
    try {
      const agencyId = parseInt(req.params.agencyId);
      const assistants = await storage.getAssistantsByAgency(agencyId);
      res.json(assistants);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch agency assistants", error });
    }
  });

  // Get conversations for a client
  app.get("/api/clients/:clientId/conversations", async (req, res) => {
    try {
      const clientId = parseInt(req.params.clientId);
      const conversations = await storage.getConversationsByClient(clientId);
      res.json(conversations);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch client conversations", error });
    }
  });

  // Get conversation details with messages
  app.get("/api/conversations/:conversationId", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);
      const conversation = await storage.getConversationWithMessages(conversationId);
      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found" });
      }
      res.json(conversation);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch conversation", error });
    }
  });

  // Take over conversation (human intervention)
  app.post("/api/conversations/:conversationId/takeover", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);
      const { agentId, agentName } = req.body;

      // Check if conversation is already under human control
      const currentConversation = await storage.getConversationWithMessages(conversationId);
      if (currentConversation?.isHumanTaken) {
        console.log('⚠️ Conversation already under human control, skipping takeover notification');
        return res.json({ success: true, conversation: currentConversation, message: 'Already under human control' });
      }

      const updatedConversation = await storage.takeControlOfConversation(conversationId, agentId || 1);

      // Send WebSocket notification to widget about human takeover (only if not already taken)
      if (updatedConversation && !currentConversation?.isHumanTaken) {
        const takeoverNotification = {
          type: 'human_takeover_started',
          conversationId,
          sessionId: updatedConversation.sessionId,
          agentName: agentName || 'Support Agent',
          timestamp: Date.now()
        };

        // Broadcast only to widget connections (not dashboard)
        const connections = activeConnections.get(conversationId);
        if (connections && connections.size > 0) {
          let widgetClients = 0;
          connections.forEach((client: any) => {
            if (client.readyState === WebSocket.OPEN && client.clientType === 'widget') {
              client.send(JSON.stringify(takeoverNotification));
              widgetClients++;
            }
          });
          console.log('🚨 Sent human takeover notification to', widgetClients, 'widget clients for conversation:', conversationId);
        }
      }

      res.json({ success: true, conversation: updatedConversation });
    } catch (error) {
      console.error('Error taking over conversation:', error);
      res.status(500).json({ message: "Failed to take over conversation", error });
    }
  });

  // Release conversation back to AI
  app.post("/api/conversations/:conversationId/release", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);

      const updatedConversation = await storage.releaseConversation(conversationId);

      // Send WebSocket notification to widget about AI resuming control
      if (updatedConversation) {
        const releaseNotification = {
          type: 'human_takeover_ended',
          conversationId,
          sessionId: updatedConversation.sessionId
        };

        // Broadcast only to widget connections (not dashboard)
        const connections = activeConnections.get(conversationId);
        if (connections && connections.size > 0) {
          let widgetClients = 0;
          connections.forEach((client: any) => {
            if (client.readyState === WebSocket.OPEN && client.clientType === 'widget') {
              client.send(JSON.stringify(releaseNotification));
              widgetClients++;
            }
          });
          console.log('🤖 Sent AI resumed notification to', widgetClients, 'widget clients for conversation:', conversationId);
        }
      }

      res.json({ success: true, conversation: updatedConversation });
    } catch (error) {
      console.error('Error releasing conversation:', error);
      res.status(500).json({ message: "Failed to release conversation", error });
    }
  });

  // Get specific conversation with messages
  app.get("/api/conversations/:conversationId", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);
      const conversation = await storage.getConversationWithMessages(conversationId);

      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found" });
      }

      res.json(conversation);
    } catch (error) {
      console.error('Error fetching conversation:', error);
      res.status(500).json({ message: "Failed to fetch conversation", error });
    }
  });

  // Send human message to conversation
  app.post("/api/conversations/:conversationId/send-message", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.conversationId);
      const { content, sender = 'human' } = req.body;

      // Create the human message
      const message = await storage.createMessage({
        conversationId,
        content,
        sender,
        messageType: 'text',
        metadata: { humanSent: true }
      });

      // Get conversation details for WebSocket notification
      const conversation = await storage.getConversationWithMessages(conversationId);

      // Broadcast the message via WebSocket to the widget and dashboard
      if (conversation) {
        const messageData = {
          type: 'new_message',
          conversationId,
          sessionId: conversation.sessionId,
          message: {
            id: message.id,
            content,
            sender: 'human',
            timestamp: message.timestamp
          }
        };

        // Broadcast to all connected clients for this conversation
        const connections = activeConnections.get(conversationId);
        if (connections && connections.size > 0) {
          connections.forEach((client: any) => {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify(messageData));
            }
          });
          console.log('💬 Sent human message to', connections.size, 'clients for conversation:', conversationId);
        }
      }

      res.json({ success: true, message });
    } catch (error) {
      console.error('Error sending human message:', error);
      res.status(500).json({ message: "Failed to send human message", error });
    }
  });

  // Webhook endpoint to receive real conversations from N8N
  app.post("/api/webhook/conversation", async (req, res) => {
    try {
      const { assistantId, sessionId, userId, message, sender, messageType = 'text' } = req.body;

      // Find or create conversation
      let conversation = await storage.getConversationBySessionId(assistantId, sessionId);
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          sessionId,
          userId,
          status: 'active'
        });
      }

      // Check if conversation is under human control
      const isHumanControlled = conversation.isHumanTaken;

      // Create message
      const newMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: message,
        sender, // 'user' or 'ai'
        messageType,
        metadata: req.body.metadata || {}
      });

      // IMPORTANT: Always broadcast user messages immediately to dashboard
      if (sender === 'user') {
        console.log(`💬 Broadcasting user message for conversation ${conversation.id} (Human control: ${isHumanControlled})`);
        broadcastToConversation(conversation.id, {
          type: 'new_message',
          conversationId: conversation.id,
          sessionId: conversation.sessionId,
          message: {
            id: newMessage.id,
            content: message,
            sender: 'user',
            timestamp: newMessage.timestamp
          }
        });
      }

      // If under human control, don't send to N8N - let human handle it
      if (isHumanControlled) {
        console.log(`🎯 Message saved for human-controlled conversation ${conversation.id}`);
        return res.json({ success: true, conversationId: conversation.id, humanControlled: true });
      }

      // If not under human control, continue with AI processing WITH widget configuration
      const assistant = await storage.getAssistant(assistantId);
      if (assistant && assistant.n8nWebhookUrl) {
        try {
          // Get widget configuration to check for humanized responses
          const widget = await storage.getWidgetByAssistant(assistantId);
          const enableHumanizedResponses = widget?.enableHumanizedResponses || false;
          const responseDelaySeconds = widget?.responseDelaySeconds || 2;
          const maxResponseMessages = widget?.maxResponseMessages || 4;

          console.log(`🤖 AI Processing for conversation ${conversation.id}:`, {
            enableHumanizedResponses,
            responseDelaySeconds,
            maxResponseMessages
          });

          const headers: HeadersInit = {
            'Content-Type': 'application/json'
          };

          if (assistant.n8nWebhookSecret) {
            headers['Authorization'] = `Bearer ${assistant.n8nWebhookSecret}`;
          }

          const n8nResponse = await fetch(assistant.n8nWebhookUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              message,
              sessionId,
              timestamp: new Date().toISOString(),
              type: "conversation",
              sender: "user"
            })
          });

          if (n8nResponse.ok) {
            const responseText = await n8nResponse.text();
            let responseData;

            try {
              responseData = JSON.parse(responseText);
            } catch {
              responseData = responseText;
            }

            // Extract the actual message content
            let botMessage = '';
            if (typeof responseData === 'string') {
              botMessage = responseData;
            } else if (Array.isArray(responseData) && responseData.length > 0) {
              if (responseData[0].output) {
                botMessage = responseData[0].output;
              } else if (responseData[0].message) {
                botMessage = responseData[0].message;
              } else {
                botMessage = JSON.stringify(responseData[0], null, 2);
              }
            } else if (responseData && responseData.output) {
              botMessage = responseData.output;
            } else if (responseData && responseData.message) {
              botMessage = responseData.message;
            } else {
              botMessage = JSON.stringify(responseData, null, 2);
            }

            console.log(`📤 Sending single AI response for conversation ${conversation.id}`);

            // Always send as single message - humanization happens in widget if enabled
            const aiMessage = await storage.createMessage({
              conversationId: conversation.id,
              content: botMessage,
              sender: 'ai',
              messageType: 'text'
            });

            // Broadcast AI response to connected clients
            broadcastToConversation(conversation.id, {
              type: 'new_message',
              conversationId: conversation.id,
              sessionId: conversation.sessionId,
              message: {
                id: aiMessage.id,
                content: botMessage,
                sender: 'ai',
                timestamp: aiMessage.timestamp
              }
            });
          }
        } catch (n8nError) {
          console.error('Error calling N8N webhook:', n8nError);
          // Send fallback message if N8N fails
          const fallbackMessage = await storage.createMessage({
            conversationId: conversation.id,
            content: 'Lo siento, no pude procesar tu mensaje en este momento. Por favor, inténtalo de nuevo.',
            sender: 'ai',
            messageType: 'text'
          });

          broadcastToConversation(conversation.id, {
            type: 'new_message',
            conversationId: conversation.id,
            sessionId: conversation.sessionId,
            message: {
              id: fallbackMessage.id,
              content: 'Lo siento, no pude procesar tu mensaje en este momento. Por favor, inténtalo de nuevo.',
              sender: 'ai',
              timestamp: fallbackMessage.timestamp
            }
          });
        }
      }

      res.json({ success: true, conversationId: conversation.id });
    } catch (error) {
      console.error('Error processing webhook:', error);
      res.status(500).json({ message: "Failed to process conversation webhook", error });
    }
  });

  // Check conversation status for human takeover
  app.get("/api/conversations/status/:sessionId", async (req, res) => {
    try {
      const sessionId = req.params.sessionId;
      const conversation = await storage.getConversationBySession(sessionId);

      if (!conversation) {
        return res.json({ isHumanTaken: false });
      }

      res.json({ 
        isHumanTaken: conversation.isHumanTaken || false,
        status: conversation.status,
        humanAgentId: conversation.humanAgentId 
      });
    } catch (error) {
      console.error('Error checking conversation status:', error);
      res.status(500).json({ message: "Failed to check conversation status", error });
    }
  });

  // Delete message endpoint
  app.delete("/api/messages/:messageId", async (req, res) => {
    try {
      const messageId = parseInt(req.params.messageId);

      // Delete the message
      await storage.deleteMessage(messageId);

      res.json({ success: true, message: "Message deleted successfully" });
    } catch (error) {
      console.error('Error deleting message:', error);
      res.status(500).json({ message: "Failed to delete message", error });
    }
  });

  // Get single assistant
  app.get('/api/assistants/:id', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.id);
      const assistant = await storage.getAssistant(assistantId);
      if (!assistant) {
        return res.status(404).json({ message: 'Assistant not found' });
      }
      res.json(assistant);
    } catch (error) {
      console.error('Error fetching assistant:', error);
      res.status(500).json({ message: 'Failed to fetch assistant' });
    }
  });

  // Widget routes - endpoint moved to avoid duplication

  // Get widget by ID
  app.get("/api/widgets/:id", async (req, res) => {
    try {
      const widgetId = parseInt(req.params.id);
      const widget = await storage.getWidget(widgetId);
      if (!widget) {
        return res.status(404).json({ message: "Widget not found" });
      }
      res.json(widget);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch widget", error });
    }
  });

  app.get("/api/assistants/:assistantId/widget", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const widget = await storage.getWidgetByAssistant(assistantId);
      if (!widget) {
        return res.status(404).json({ message: "Widget not found" });
      }
      res.json(widget);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch widget", error });
    }
  });

  app.put("/api/widgets/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      console.log('Updating widget:', id, 'with data:', req.body);

      const data = widgetConfigSchema.parse(req.body);

      const widget = await storage.getWidget(id);
      if (!widget) {
        return res.status(404).json({ message: "Widget not found" });
      }

      const embedCode = generateEmbedCode(widget.assistantId, data);

      // Prepare update data with all fields from the schema
      const updateData = {
        configuration: JSON.stringify(data),
        embedCode,
        theme: data.theme,
        position: data.position,
        welcomeMessage: data.welcomeMessage,
        size: data.size,
        isActive: data.isActive,
        enableMessageBuffer: data.enableMessageBuffer ?? false,
        bufferDelaySeconds: data.bufferDelaySeconds ?? 5,
        enableHumanizedResponses: data.enableHumanizedResponses ?? false,
        responseDelaySeconds: data.responseDelaySeconds ?? 2,
        maxResponseMessages: data.maxResponseMessages ?? 4
      };

      console.log('Updating widget with complete data:', updateData);
      const updatedWidget = await storage.updateWidget(id, updateData);

      console.log('Widget updated successfully:', updatedWidget);
      res.json(updatedWidget);
    } catch (error) {
      console.error("Error updating widget:", error);
      res.status(400).json({ message: "Invalid widget configuration", error: error instanceof Error ? error.message : error });
    }
  });

  // Update assistant (PATCH and PUT)
  const updateAssistantHandler = async (req: any, res: any) => {
    try {
      const assistantId = parseInt(req.params.id);
      const updates = req.body;

      console.log('Updating assistant:', assistantId, 'with data:', updates);
      console.log('Updates clientId type:', typeof updates.clientId);

      // Check if webhook URL has changed - if so, reset verification
      if (updates.n8nWebhookUrl) {
        const existingAssistant = await storage.getAssistant(assistantId);
        if (existingAssistant && existingAssistant.n8nWebhookUrl !== updates.n8nWebhookUrl) {
          // URL changed - reset verification status
          (updates as any).webhookVerified = false;
          (updates as any).lastVerifiedWebhookUrl = null;
          (updates as any).webhookVerifiedAt = null;
        }
      }

      // Validate the update data using a partial schema
      const updateSchema = insertAssistantSchema.partial();
      const validatedUpdates = updateSchema.parse(updates);

      console.log('Validated updates:', validatedUpdates);

      const assistant = await storage.updateAssistant(assistantId, validatedUpdates);
      console.log('Updated assistant result:', assistant);
      res.json(assistant);
    } catch (error) {
      console.error('Error updating assistant:', error);
      res.status(500).json({ message: 'Failed to update assistant', error: error instanceof Error ? error.message : error });
    }
  };

  app.patch('/api/assistants/:id', updateAssistantHandler);
  app.put('/api/assistants/:id', updateAssistantHandler);

  // Delete assistant
  app.delete('/api/assistants/:id', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.id);
      await storage.deleteAssistant(assistantId);
      res.json({ success: true, message: 'Assistant deleted successfully' });
    } catch (error) {
      console.error('Error deleting assistant:', error);
      res.status(500).json({ message: 'Failed to delete assistant' });
    }
  });

  // Sync real conversations from N8N
  app.post("/api/assistants/:id/sync-n8n-conversations", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.id);

      // Get the assistant to retrieve webhook URL
      const assistant = await db.select().from(assistants).where(eq(assistants.id, assistantId)).limit(1);
      if (!assistant.length) {
        return res.status(404).json({ error: "Assistant not found" });
      }

      const webhookUrl = assistant[0].n8nWebhookUrl;
      if (!webhookUrl) {
        return res.status(400).json({ error: "No N8N webhook URL configured for this assistant" });
      }

      console.log(`Starting N8N conversation sync for assistant ${assistantId} with webhook: ${webhookUrl}`);

      // Get client and agency for N8N credentials
      const client = assistant[0].clientId ? await storage.getClient(assistant[0].clientId) : null;
      const agency = client ? await storage.getAgency(client.agencyId) : null;

      // Extract workflow ID from webhook URL
      const workflowId = extractWorkflowIdFromWebhook(webhookUrl);
      if (!workflowId) {
        return res.status(400).json({ error: 'Could not extract workflow ID from webhook URL' });
      }

      // Initialize N8N service with agency-specific credentials
      const n8nServiceInstance = new N8NService(agency?.n8nApiKey || undefined, agency?.n8nBaseUrl || undefined);
      const syncedCount = await n8nServiceInstance.syncConversationsToDatabase(workflowId, assistantId);

      res.json({ 
        success: true, 
        message: `Successfully synced ${syncedCount} conversations from N8N`,
        syncedConversations: syncedCount
      });
    } catch (error) {
      console.error("Error syncing N8N conversations:", error);
      res.status(500).json({ 
        error: "Failed to sync conversations from N8N",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Validate webhook and mark as verified
  app.post('/api/assistants/:id/validate-webhook', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.id);
      const { testMessage, webhookUrl } = req.body;

      console.log('Validating webhook for assistant:', assistantId, 'URL:', webhookUrl);

      if (!webhookUrl) {
        return res.status(400).json({ 
          success: false, 
          message: "Webhook URL is required" 
        });
      }

      // Mark webhook as verified in database immediately (since the test was successful from frontend)
      const updatedAssistant = await storage.updateAssistant(assistantId, {
        webhookVerified: true,
        lastVerifiedWebhookUrl: webhookUrl,
        webhookVerifiedAt: new Date()
      });

      console.log('Assistant updated with webhook verification:', updatedAssistant);

      res.json({
        success: true,
        message: "Webhook verified successfully",
        assistant: updatedAssistant
      });

    } catch (error) {
      console.error('Error validating webhook:', error);
      res.status(400).json({
        success: false,
        message: `Error updating verification status: ${error instanceof Error ? error.message : error}`
      });
    }
  });

  // Conversation routes
  app.get("/api/assistants/:assistantId/conversations", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const conversations = await storage.getConversationsByAssistant(assistantId);
      res.json(conversations);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch conversations", error });
    }
  });

  app.get("/api/conversations/:id/messages", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.id);
      const messages = await storage.getMessagesByConversation(conversationId);
      res.json(messages);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch messages", error });
    }
  });

  app.post("/api/conversations/:id/take-control", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.id);
      const data = takeControlSchema.parse(req.body);

      const conversation = await storage.takeControlOfConversation(conversationId, data.agentId);

      // Notify all connected clients about the takeover
      broadcastToConversation(conversationId, {
        type: 'human_takeover',
        conversation
      });

      res.json(conversation);
    } catch (error) {
      res.status(400).json({ message: "Failed to take control", error });
    }
  });

  // N8N webhook endpoint
  app.post("/api/webhook/:assistantId", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const data = webhookMessageSchema.parse(req.body);

      // Find or create conversation
      let conversation = await storage.getConversationBySessionId(assistantId, data.sessionId);
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          sessionId: data.sessionId,
          status: 'active'
        });
      }

      // Create user message
      const userMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: data.content,
        sender: data.sender,
        messageType: data.messageType,
        metadata: data.metadata
      });

      // Broadcast user message to connected clients
      broadcastToConversation(conversation.id, {
        type: 'new_message',
        message: userMessage,
        conversation
      });

      // Get assistant details for webhook URL
      const assistant = await storage.getAssistant(assistantId);
      if (assistant && assistant.n8nWebhookUrl) {
        try {
          // Send to N8N webhook
          const n8nResponse = await fetch(assistant.n8nWebhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: data.content,
              sessionId: data.sessionId,
              assistantId: assistantId,
              conversationId: conversation.id
            })
          });

          if (n8nResponse.ok) {
            const responseData = await n8nResponse.text();

            // Create AI response message
            const aiMessage = await storage.createMessage({
              conversationId: conversation.id,
              content: responseData || 'Recibí tu mensaje, déjame procesarlo.',
              sender: 'ai',
              messageType: 'text'
            });

            // Broadcast AI response to connected clients
            broadcastToConversation(conversation.id, {
              type: 'new_message',
              message: aiMessage,
              conversation
            });
          }
        } catch (n8nError) {
          console.error('Error calling N8N webhook:', n8nError);

          // Send fallback message
          const fallbackMessage = await storage.createMessage({
            conversationId: conversation.id,
            content: 'Lo siento, no pude procesar tu mensaje en este momento. Por favor, inténtalo de nuevo.',
            sender: 'ai',
            messageType: 'text'
          });

          broadcastToConversation(conversation.id, {
            type: 'new_message',
            message: fallbackMessage,
            conversation
          });
        }
      }

      res.json({ success: true, messageId: userMessage.id, conversationId: conversation.id });
    } catch (error) {
      console.error('Webhook processing error:', error);
      res.status(400).json({ message: "Webhook processing failed", error });
    }
  });

  // Direct message endpoint for AI responses
  app.post("/api/messages", async (req, res) => {
    try {
      const { assistantId, sessionId, content, sender, messageType } = req.body;

      // Find or create conversation
      let conversation = await storage.getConversationBySessionId(assistantId, sessionId);
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          sessionId,
          status: 'active'
        });
      }

      // Create message
      const message = await storage.createMessage({
        conversationId: conversation.id,
        content,
        sender,
        messageType: messageType || 'text'
      });

      // Broadcast message to connected clients
      broadcastToConversation(conversation.id, {
        type: 'new_message',
        message,
        conversation
      });

      res.json({ success: true, messageId: message.id });
    } catch (error) {
      console.error('Error creating message:', error);
      res.status(400).json({ message: "Failed to create message", error });
    }
  });

  // N8N response webhook endpoint
  app.post("/api/webhook/:assistantId/response", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const { sessionId, response, conversationId } = req.body;

      let conversation;
      if (conversationId) {
        // Find conversation by ID - method needs to be implemented in storage
        const allConversations = await storage.getAllConversations();
        conversation = allConversations.find((c: any) => c.id === conversationId);
      } else {
        conversation = await storage.getConversationBySessionId(assistantId, sessionId);
      }

      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found" });
      }

      // Create AI response message
      const aiMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: response,
        sender: 'ai',
        messageType: 'text'
      });

      // Broadcast AI response to connected clients
      broadcastToConversation(conversation.id, {
        type: 'new_message',
        message: aiMessage,
        conversation
      });

      res.json({ success: true, messageId: aiMessage.id });
    } catch (error) {
      console.error('N8N response webhook error:', error);
      res.status(400).json({ message: "Failed to process N8N response", error });
    }
  });

  // Test webhook endpoint for assistant configuration testing
  app.post("/api/webhook/test", async (req, res) => {
    try {
      console.log("Test webhook received:", req.body);
      res.json({ 
        success: true, 
        message: "Test webhook endpoint is working correctly",
        receivedData: req.body 
      });
    } catch (error) {
      res.status(400).json({ message: "Test webhook failed", error });
    }
  });

  // Widget embed endpoint
  app.get("/api/widget/:assistantId/embed", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const widget = await storage.getWidgetByAssistant(assistantId);

      if (!widget) {
        return res.status(404).json({ message: "Widget not found" });
      }

      const config = widget.configuration as WidgetConfig;
      const widgetHtml = generateWidgetHtml(assistantId, config);

      res.setHeader('Content-Type', 'text/html');
      res.send(widgetHtml);
    } catch (error) {
      res.status(500).json({ message: "Failed to generate widget", error });
    }
  });

  // Client authentication routes
  app.post("/api/auth/client/login", async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ 
          success: false, 
          message: "Email y contraseña son requeridos" 
        });
      }

      // Find client by dashboard email and password
      const [client] = await db
        .select()
        .from(clients)
        .where(
          and(
            eq(clients.dashboardEmail, email),
            eq(clients.dashboardPassword, password)
          )
        );

      if (!client) {
        return res.status(401).json({ 
          success: false, 
          message: "Credenciales incorrectas" 
        });
      }

      // Return success with client data (excluding sensitive info)
      const clientData = {
        id: client.id,
        name: client.name,
        email: client.email,
        dashboardEmail: client.dashboardEmail,
        domain: client.domain,
        logo: client.logo,
        status: client.status
      };

      res.json({ 
        success: true, 
        client: clientData,
        message: "Login exitoso" 
      });
    } catch (error) {
      console.error('Client login error:', error);
      res.status(500).json({ 
        success: false, 
        message: "Error interno del servidor" 
      });
    }
  });

  // Get client conversations for client dashboard
  app.get("/api/clients/:clientId/conversations", async (req, res) => {
    try {
      const clientId = parseInt(req.params.clientId);

      // Get all assistants for this client
      const clientAssistants = await db
        .select()
        .from(assistants)
        .where(eq(assistants.clientId, clientId));

      if (clientAssistants.length === 0) {
        return res.json([]);
      }

      const assistantIds = clientAssistants.map(a => a.id);

      // Get conversations for these assistants
      const clientConversations = await db
        .select()
        .from(conversations)
        .where(inArray(conversations.assistantId, assistantIds))
        .orderBy(desc(conversations.startedAt));

      // Get messages for each conversation
      const conversationsWithMessages = await Promise.all(
        clientConversations.map(async (conversation) => {
          const conversationMessages = await db
            .select()
            .from(messages)
            .where(eq(messages.conversationId, conversation.id))
            .orderBy(messages.timestamp);

          const assistant = clientAssistants.find(a => a.id === conversation.assistantId);

          return {
            ...conversation,
            messages: conversationMessages,
            assistantName: assistant?.name || 'Unknown'
          };
        })
      );

      res.json(conversationsWithMessages);
    } catch (error) {
      console.error('Error fetching client conversations:', error);
      res.status(500).json({ message: "Failed to fetch conversations", error });
    }
  });

  // Sync N8N conversations for client dashboard
  app.post("/api/clients/:clientId/sync-n8n-conversations", async (req, res) => {
    try {
      const clientId = parseInt(req.params.clientId);
      console.log(`🔄 Starting N8N sync for client ${clientId}`);

      // Get client and agency for N8N credentials
      const client = await storage.getClient(clientId);
      if (!client) {
        console.log(`❌ Client ${clientId} not found`);
        return res.status(404).json({ error: "Client not found" });
      }

      const agency = await storage.getAgency(client.agencyId);
      console.log(`📋 Agency: ${agency?.name}, N8N configured: ${agency?.n8nApiKey ? 'Yes' : 'No'}`);

      // Get all assistants for this client
      const clientAssistants = await db
        .select()
        .from(assistants)
        .where(eq(assistants.clientId, clientId));

      console.log(`🤖 Found ${clientAssistants.length} assistants for client`);

      if (clientAssistants.length === 0) {
        return res.json({ success: true, message: "No assistants found for this client", syncedConversations: 0 });
      }

      let totalSynced = 0;
      let processedAssistants = 0;

      // Sync conversations for each assistant with N8N webhook
      for (const assistant of clientAssistants) {
        console.log(`\n📡 Processing assistant: ${assistant.name}`);
        console.log(`   Webhook URL: ${assistant.n8nWebhookUrl || 'Not configured'}`);

        if (assistant.n8nWebhookUrl) {
          // Extract workflow ID from webhook URL
          const workflowId = extractWorkflowIdFromWebhook(assistant.n8nWebhookUrl);
          console.log(`   Workflow ID: ${workflowId}`);

          if (workflowId) {
            try {
              // Initialize N8N service with agency-specific credentials
              const n8nServiceInstance = new N8NService(agency?.n8nApiKey || undefined, agency?.n8nBaseUrl || undefined);
              const syncedCount = await n8nServiceInstance.syncConversationsToDatabase(workflowId, assistant.id);
              totalSynced += syncedCount;
              processedAssistants++;
              console.log(`   ✅ Synced ${syncedCount} conversations for ${assistant.name}`);
            } catch (assistantError) {
              console.error(`   ❌ Error syncing assistant ${assistant.name}:`, assistantError);
            }
          } else {
            console.log(`   ⚠️ Could not extract workflow ID from webhook URL`);
          }
        } else {
          console.log(`   ⚠️ No N8N webhook configured for ${assistant.name}`);
        }
      }

      console.log(`\n🎉 Sync complete! Processed ${processedAssistants}/${clientAssistants.length} assistants, synced ${totalSynced} conversations`);

      res.json({ 
        success: true, 
        message: `Processed ${processedAssistants} assistants and synced ${totalSynced} conversations from N8N`,
        syncedConversations: totalSynced,
        processedAssistants,
        totalAssistants: clientAssistants.length
      });
    } catch (error) {
      console.error("❌ Error syncing N8N conversations for client:", error);
      res.status(500).json({ 
        error: "Failed to sync conversations from N8N",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Agency configuration routes
  app.get("/api/agencies/:agencyId", async (req, res) => {
    try {
      const agencyId = parseInt(req.params.agencyId);
      const agency = await storage.getAgency(agencyId);
      if (!agency) {
        return res.status(404).json({ message: "Agency not found" });
      }
      res.json(agency);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch agency", error });
    }
  });

  app.patch("/api/agencies/:agencyId", async (req, res) => {
    try {
      const agencyId = parseInt(req.params.agencyId);
      const updates = req.body;

      const agency = await storage.updateAgency(agencyId, updates);
      res.json(agency);
    } catch (error) {
      console.error('Error updating agency:', error);
      res.status(500).json({ message: "Failed to update agency", error });
    }
  });

  // Analytics routes
  app.get("/api/agencies/:agencyId/stats", async (req, res) => {
    try {
      const agencyId = parseInt(req.params.agencyId);
      const stats = await storage.getAgencyStats(agencyId);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch stats", error });
    }
  });

  app.get("/api/clients/:clientId/stats", async (req, res) => {
    try {
      const clientId = parseInt(req.params.clientId);
      const stats = await storage.getClientStats(clientId);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch client stats", error });
    }
  });

  // Create widget - moved to avoid duplication
  app.post("/api/widgets", async (req, res) => {
    try {
      console.log('Creating widget with data:', req.body);
      const data = insertWidgetSchema.parse(req.body);

      // Prepare data with defaults for embed code generation
      const preparedData = {
        ...data,
        isActive: data.isActive ?? true,
        theme: (data.theme || 'blue') as 'blue' | 'green' | 'orange' | 'purple' | 'custom'
      };
      
      // Generate embed code
      const embedCode = generateEmbedCode(data.assistantId, preparedData);
      const widgetData = { 
        ...data, 
        embedCode,
        isActive: data.isActive ?? true,
        theme: (data.theme || 'blue') as 'blue' | 'green' | 'orange' | 'purple' | 'custom',
        position: (data.position || 'bottom-right') as 'bottom-right' | 'bottom-left',
        size: (data.size || 'medium') as 'small' | 'medium' | 'large',
        // Ensure all humanized response fields are included
        enableMessageBuffer: data.enableMessageBuffer ?? false,
        bufferDelaySeconds: data.bufferDelaySeconds ?? 5,
        enableHumanizedResponses: data.enableHumanizedResponses ?? false,
        responseDelaySeconds: data.responseDelaySeconds ?? 2,
        maxResponseMessages: data.maxResponseMessages ?? 4
      };

      const widget = await storage.createWidget(widgetData);
      res.json(widget);
    } catch (error) {
      console.error('Widget creation error:', error);
      res.status(400).json({ message: "Invalid widget data", error: error instanceof Error ? error.message : error });
    }
  });

  // Multimedia processing endpoints

  // Process image with AI analysis
  app.post('/api/multimedia/process-image', uploadMemory.single('file'), async (req, res) => {
    try {
      if (!req.file || !req.file.mimetype.startsWith('image/')) {
        return res.status(400).json({ error: 'Invalid image file' });
      }

      const analysis = await analyzeImage(req.file.buffer, req.file.mimetype);

      res.json({
        success: true,
        analysis,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size
      });
    } catch (error) {
      console.error('Error processing image:', error);
      res.status(500).json({ error: 'Failed to process image' });
    }
  });

  // Process audio with transcription
  app.post('/api/multimedia/process-audio', uploadMemory.single('file'), async (req, res) => {
    try {
      console.log('🎤 Received audio processing request:', {
        hasFile: !!req.file,
        mimetype: req.file?.mimetype,
        size: req.file?.size,
        originalname: req.file?.originalname
      });

      const validAudioTypes = ['audio/', 'video/'];
      if (!req.file || !validAudioTypes.some(type => req.file!.mimetype.startsWith(type))) {
        console.log('❌ Invalid audio file:', req.file?.mimetype);
        return res.status(400).json({ error: 'Invalid audio file' });
      }

      console.log('🎤 Starting audio transcription...');
      const transcription = await transcribeAudio(req.file.buffer, req.file.originalname);
      console.log('✅ Audio transcription successful:', transcription.text);

      res.json({
        success: true,
        transcription,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size
      });
    } catch (error) {
      console.error('❌ Error processing audio:', error);
      res.status(500).json({ 
        error: 'Failed to process audio',
        details: error instanceof Error ? error.message : String(error) 
      });
    }
  });

  // Process document with content analysis
  app.post('/api/multimedia/process-document', uploadMemory.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file provided' });
      }

      let content = '';

      if (req.file.mimetype === 'text/plain') {
        content = req.file.buffer.toString('utf-8');
      } else {
        // For other document types, we'll need additional libraries
        // For now, return the basic file info
        return res.json({
          success: true,
          analysis: `Documento recibido: ${req.file.originalname}. El análisis completo de documentos PDF y Word se implementará próximamente.`,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size
        });
      }

      const analysis = await analyzeDocument(content, req.file.originalname);

      res.json({
        success: true,
        analysis,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size
      });
    } catch (error) {
      console.error('Error processing document:', error);
      res.status(500).json({ error: 'Failed to process document' });
    }
  });

  // Split response into humanized messages endpoint
  app.post('/api/multimedia/split-response', async (req, res) => {
    try {
      const { response, maxMessages } = req.body;

      if (!response || typeof response !== 'string') {
        return res.status(400).json({ message: 'Response is required' });
      }

      const result = await splitResponseIntoHumanMessages(response, maxMessages || 4);

      res.json(result);
    } catch (error) {
      console.error("Error splitting response:", error);
      res.status(500).json({ 
        message: "Error al dividir la respuesta",
        error: error instanceof Error ? error.message : "Error desconocido"
      });
    }
  });

  // Widget image upload endpoint
  app.post('/api/widgets/upload-image', upload.single('image'), (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      const imageUrl = `/uploads/${req.file.filename}`;
      res.json({ 
        success: true, 
        imageUrl,
        filename: req.file.filename 
      });
    } catch (error) {
      console.error('Error uploading image:', error);
      res.status(500).json({ error: 'Failed to upload image' });
    }
  });

  // Serve uploaded files
  app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

  // WhatsApp webhook endpoint for Evolution API - Optimized
  app.post("/api/webhook/whatsapp/:assistantId", async (req, res) => {
    const startTime = Date.now();
    let assistantId: number;
    
    try {
      assistantId = parseInt(req.params.assistantId);
      
      // Quick validation and immediate response
      if (!req.body || typeof req.body !== 'object' || !assistantId) {
        return res.status(200).json({ 
          success: true, 
          message: 'Invalid webhook data',
          processed: false 
        });
      }

      // Respond immediately to Evolution API to prevent timeouts
      res.status(200).json({ 
        success: true, 
        message: 'Webhook received',
        timestamp: new Date().toISOString() 
      });

      console.log('📱 WhatsApp webhook received for assistant:', assistantId);
      const { event, data } = req.body;

      // Handle QR Code updates with better error handling
      if (event === 'qrcode.updated') {
        console.log('📱 QR Code update event for assistant:', assistantId);
        
        try {
          const { qrcode } = data;
          if (qrcode && qrcode.base64) {
            const instance = await storage.getEvolutionWhatsappInstance(assistantId);
            if (instance) {
              await storage.updateEvolutionWhatsappInstance(instance.id, {
                qrCode: qrcode.base64,
                connectionStatus: 'connecting',
                lastConnectionAt: new Date()
              });
              console.log('✅ QR Code updated successfully in database');
            }
          }
        } catch (error) {
          console.error('❌ Error updating QR code:', error);
        }
        return;
      }

      // Handle connection status updates with phone number extraction
      if (event === 'connection.update') {
        console.log(`📞 Connection update for assistant ${assistantId}:`, data.state);
        
        try {
          const instance = await storage.getEvolutionWhatsappInstance(assistantId);
          if (instance) {
            const updateData: any = {
              lastConnectionAt: new Date()
            };

            // Map connection states
            if (data.state === 'open') {
              updateData.connectionStatus = 'connected';
              
              // Try to extract phone number from connection data
              if (data.user && data.user.id) {
                const phoneNumber = data.user.id.split(':')[0];
                if (phoneNumber) {
                  updateData.phoneNumber = `+${phoneNumber}`;
                  console.log('📱 Phone number extracted:', updateData.phoneNumber);
                }
              }
            } else if (data.state === 'close') {
              updateData.connectionStatus = 'disconnected';
            } else if (data.state === 'connecting') {
              updateData.connectionStatus = 'connecting';
            }

            await storage.updateEvolutionWhatsappInstance(instance.id, updateData);
            console.log(`✅ Connection status updated to: ${updateData.connectionStatus}`);
          }
        } catch (error) {
          console.error('❌ Error updating connection status:', error);
        }
        return;
      }

      // Only process message events
      if (event !== 'messages.upsert') {
        console.log(`ℹ️ Ignoring webhook event: ${event}`);
        return;
      }

      // Extract and validate message data
      const messageData = data;
      const { key, message, messageTimestamp, pushName } = messageData;
      
      // Extract sender information
      const from = key?.remoteJid?.replace('@s.whatsapp.net', '') || 
                   key?.participant?.replace('@s.whatsapp.net', '');
      
      if (!from || !message) {
        console.log('❌ Invalid message data - missing sender or message content');
        return;
      }

      // Skip echo messages and old messages
      if (key?.fromMe || (messageTimestamp && Date.now() - (messageTimestamp * 1000) > 300000)) {
        console.log('⚠️ Skipping echo or old message');
        return;
      }

      console.log('📨 Processing WhatsApp message:', {
        assistantId,
        from: from.substring(0, 8) + '...',
        pushName,
        messageId: key?.id?.substring(0, 10) + '...',
        messageType: Object.keys(message)[0]
      });

      // Enhanced message content extraction with AI processing and better labeling
      let messageContent = '';
      let messageType = 'text';
      let mediaInfo = null;
      let processedContent = '';
      let channelInfo = {
        platform: 'whatsapp',
        source: 'evolution-api',
        phoneNumber: from,
        pushName: pushName || 'Usuario WhatsApp',
        messageId: key?.id,
        timestamp: messageTimestamp ? messageTimestamp * 1000 : Date.now()
      };

      if (message.conversation) {
        messageContent = `[WhatsApp] ${message.conversation}`;
        messageType = 'text';
      } else if (message.extendedTextMessage?.text) {
        messageContent = `[WhatsApp] ${message.extendedTextMessage.text}`;
        messageType = 'text';
      } else if (message.imageMessage) {
        messageContent = `[WhatsApp - Imagen] ${message.imageMessage.caption || 'Imagen enviada sin descripción'}`;
        messageType = 'image';
        mediaInfo = {
          mimetype: message.imageMessage.mimetype,
          url: message.imageMessage.url,
          caption: message.imageMessage.caption
        };

        // Procesar imagen con IA si tiene URL
        if (message.imageMessage.url) {
          try {
            console.log('🖼️ Procesando imagen con IA...');
            const imageResponse = await fetch(message.imageMessage.url);
            if (imageResponse.ok) {
              const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
              const analysis = await analyzeImage(imageBuffer, message.imageMessage.mimetype || 'image/jpeg');
              processedContent = `Imagen analizada: ${analysis.description}`;
              if (analysis.text) {
                processedContent += `\nTexto en la imagen: ${analysis.text}`;
              }
              if (message.imageMessage.caption) {
                processedContent += `\nComentario: ${message.imageMessage.caption}`;
              }
              messageContent = processedContent;
              console.log('✅ Imagen procesada exitosamente');
            }
          } catch (error) {
            console.error('❌ Error procesando imagen:', error);
            messageContent = message.imageMessage.caption || 'Imagen enviada (no se pudo procesar)';
          }
        }
      } else if (message.audioMessage) {
        messageType = 'audio';
        mediaInfo = {
          duration: message.audioMessage.seconds,
          mimetype: message.audioMessage.mimetype,
          ptt: message.audioMessage.ptt,
          url: message.audioMessage.url,
          platform: 'whatsapp'
        };

        // Procesar audio con IA si tiene URL
        if (message.audioMessage.url) {
          try {
            console.log('🎤 Procesando audio con IA...');
            const audioResponse = await fetch(message.audioMessage.url);
            if (audioResponse.ok) {
              const audioBuffer = Buffer.from(await audioResponse.arrayBuffer());
              const transcription = await transcribeAudio(audioBuffer, `whatsapp_audio_${Date.now()}.ogg`);
              processedContent = `Mensaje de voz transcrito: "${transcription.text}"`;
              messageContent = processedContent;
              console.log('✅ Audio transcrito exitosamente:', transcription.text);
            }
          } catch (error) {
            console.error('❌ Error transcribiendo audio:', error);
            messageContent = '[Audio] Mensaje de voz (no se pudo transcribir)';
          }
        } else {
          messageContent = '[Audio] Mensaje de voz';
        }
      } else if (message.documentMessage) {
        messageType = 'document';
        messageContent = `[Documento] ${message.documentMessage.fileName || 'Archivo'}`;
        mediaInfo = {
          fileName: message.documentMessage.fileName,
          mimetype: message.documentMessage.mimetype,
          fileLength: message.documentMessage.fileLength,
          url: message.documentMessage.url
        };

        // Procesar documento si es de texto plano
        if (message.documentMessage.url && message.documentMessage.mimetype === 'text/plain') {
          try {
            console.log('📄 Procesando documento de texto...');
            const docResponse = await fetch(message.documentMessage.url);
            if (docResponse.ok) {
              const docContent = await docResponse.text();
              const analysis = await analyzeDocument(docContent, message.documentMessage.fileName || 'documento.txt');
              processedContent = `Documento analizado: ${analysis}`;
              messageContent = processedContent;
              console.log('✅ Documento procesado exitosamente');
            }
          } catch (error) {
            console.error('❌ Error procesando documento:', error);
            messageContent = `[Documento] ${message.documentMessage.fileName || 'Archivo'} (no se pudo procesar)`;
          }
        }
      } else if (message.videoMessage) {
        messageContent = message.videoMessage.caption || '[Video] Video enviado';
        messageType = 'video';
        mediaInfo = {
          duration: message.videoMessage.seconds,
          mimetype: message.videoMessage.mimetype,
          caption: message.videoMessage.caption,
          url: message.videoMessage.url
        };
      } else if (message.stickerMessage) {
        messageContent = '[Sticker] Sticker enviado';
        messageType = 'sticker';
      } else if (message.locationMessage) {
        messageContent = `[Ubicación] Lat: ${message.locationMessage.degreesLatitude}, Lng: ${message.locationMessage.degreesLongitude}`;
        messageType = 'location';
        mediaInfo = {
          latitude: message.locationMessage.degreesLatitude,
          longitude: message.locationMessage.degreesLongitude,
          address: message.locationMessage.address
        };
      } else {
        messageContent = '[Mensaje multimedia no soportado]';
        messageType = 'unsupported';
      }

      // Validate message content
      if (!messageContent || messageContent.trim().length === 0) {
        console.log('❌ Empty message content, skipping...');
        return;
      }

      // Use phone number as session ID for consistency
      const sessionId = `whatsapp_${from}`;

      // Get or create conversation
      let conversation = await storage.getConversationBySessionId(assistantId, sessionId);
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          sessionId,
          userId: from,
          status: 'active'
        });
        console.log('➕ Created new conversation:', conversation.id);
      }

      // Check for duplicate messages using message ID
      const existingMessages = await storage.getMessagesByConversation(conversation.id);
      const isDuplicate = existingMessages.some((msg: any) => {
        try {
          const metadata = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
          return metadata?.messageId === key?.id;
        } catch {
          return false;
        }
      });

      if (isDuplicate) {
        console.log('⚠️ Duplicate message detected, skipping...');
        return;
      }

      // Create user message with enhanced metadata and channel information
      const messageMetadata = {
        whatsapp: true,
        from,
        pushName: pushName || from,
        messageId: key?.id,
        timestamp: messageTimestamp ? messageTimestamp * 1000 : Date.now(),
        messageType,
        platform: 'whatsapp',
        evolutionApi: true,
        channelInfo,
        messageSource: 'whatsapp-evolution',
        processedByAI: !!processedContent
      };

      if (mediaInfo) {
        messageMetadata.media = mediaInfo;
      }

      const newMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: messageContent,
        sender: 'user',
        messageType,
        metadata: messageMetadata
      });

      console.log('✅ User message created:', newMessage.id);

      // Broadcast to dashboard with enhanced data
      broadcastToConversation(conversation.id, {
        type: 'new_message',
        conversationId: conversation.id,
        sessionId: conversation.sessionId,
        message: {
          id: newMessage.id,
          content: messageContent,
          sender: 'user',
          messageType,
          timestamp: newMessage.timestamp,
          senderName: pushName || from.substring(0, 8) + '...',
          platform: 'whatsapp'
        }
      });

      // Check if conversation is under human control
      if (conversation.isHumanTaken) {
        console.log('👤 Conversation under human control, skipping AI processing');
        return;
      }

      // Implement message buffer system
      const widget = await storage.getWidgetByAssistant(assistantId);
      const enableMessageBuffer = widget?.enableMessageBuffer || false;
      const bufferDelaySeconds = widget?.bufferDelaySeconds || 5;

      if (enableMessageBuffer) {
        console.log(`📦 Message buffer enabled, waiting ${bufferDelaySeconds} seconds for more messages...`);
        
        // Set a timeout to process buffered messages
        const bufferKey = `conversation_${conversation.id}`;
        
        // Clear any existing timeout for this conversation
        if (global.messageBuffers && global.messageBuffers[bufferKey]) {
          clearTimeout(global.messageBuffers[bufferKey].timeoutId);
        }
        
        // Initialize global buffer storage if not exists
        if (!global.messageBuffers) {
          global.messageBuffers = {};
        }
        
        // Add message to buffer
        if (!global.messageBuffers[bufferKey]) {
          global.messageBuffers[bufferKey] = {
            messages: [],
            timeoutId: null
          };
        }
        
        global.messageBuffers[bufferKey].messages.push({
          content: messageContent,
          timestamp: Date.now(),
          messageType,
          metadata: messageMetadata
        });
        
        // Set new timeout
        global.messageBuffers[bufferKey].timeoutId = setTimeout(async () => {
          try {
            const bufferedMessages = global.messageBuffers[bufferKey].messages;
            console.log(`📦 Processing ${bufferedMessages.length} buffered messages for conversation ${conversation.id}`);
            
            // Combine all buffered messages
            const combinedContent = bufferedMessages
              .map(msg => msg.content)
              .join('\n\n');
            
            // Clear the buffer
            delete global.messageBuffers[bufferKey];
            
            // Process combined message with AI
            await processWithAI(conversation, combinedContent, assistantId);
            
          } catch (error) {
            console.error('❌ Error processing buffered messages:', error);
            delete global.messageBuffers[bufferKey];
          }
        }, bufferDelaySeconds * 1000);
        
        console.log(`📦 Message added to buffer (${global.messageBuffers[bufferKey].messages.length} total), processing in ${bufferDelaySeconds}s`);
        return; // Don't process immediately
      }

      // Process with AI assistant (non-buffered)
      await processWithAI(conversation, messageContent, assistantId);

    } catch (error) {
      console.error('❌ Critical error in WhatsApp webhook:', error);
      
      // If response wasn't sent yet, send error response
      if (!res.headersSent) {
        res.status(200).json({ 
          success: true, 
          message: 'Webhook processed with errors',
          error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
      }
    }
  });

  // Función auxiliar para procesar mensajes con IA
  async function processWithAI(conversation: any, messageContent: string, assistantId: number) {
    try {
      const assistant = await storage.getAssistant(assistantId);
      if (assistant && assistant.n8nWebhookUrl) {
        try {
          console.log('🤖 Sending to AI assistant...');
          
          const aiPayload = {
            message: messageContent,
            sessionId,
            from,
            pushName: pushName || 'WhatsApp User',
            platform: 'whatsapp',
            messageType,
            timestamp: new Date().toISOString(),
            conversationId: conversation.id,
            assistantId,
            type: "conversation",
            sender: "user"
          };

          if (mediaInfo) {
            aiPayload.media = mediaInfo;
          }

          // Agregar información de contenido procesado por IA
          if (processedContent) {
            aiPayload.processedContent = processedContent;
            aiPayload.aiProcessed = true;
          }

          const aiResponse = await fetch(assistant.n8nWebhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(assistant.n8nWebhookSecret ? { 'Authorization': `Bearer ${assistant.n8nWebhookSecret}` } : {})
            },
            body: JSON.stringify(aiPayload),
            timeout: 25000 // 25 second timeout
          });

          if (aiResponse.ok) {
            const responseText = await aiResponse.text();
            let aiResponseContent;
            
            try {
              const responseData = JSON.parse(responseText);
              aiResponseContent = responseData.output || responseData.message || responseText;
            } catch {
              aiResponseContent = responseText;
            }

            if (aiResponseContent && aiResponseContent.trim()) {
              console.log('✅ AI response received, length:', aiResponseContent.length);
              
              // Get widget configuration to check for humanized responses
              const widget = await storage.getWidgetByAssistant(assistantId);
              const enableHumanizedResponses = widget?.enableHumanizedResponses || false;
              const responseDelaySeconds = widget?.responseDelaySeconds || 2;
              const maxResponseMessages = widget?.maxResponseMessages || 4;

              console.log(`🤖 WhatsApp Response Processing:`, {
                enableHumanizedResponses,
                responseDelaySeconds,
                maxResponseMessages,
                responseLength: aiResponseContent.length
              });

              // Aumentar el umbral a 800 caracteres para evitar división innecesaria
              if (enableHumanizedResponses && aiResponseContent.length > 800) {
                console.log('📝 Dividiendo respuesta en mensajes humanizados para WhatsApp...');
                
                try {
                  const humanizedResponse = await splitResponseIntoHumanMessages(aiResponseContent, maxResponseMessages);
                  console.log(`✅ Respuesta dividida en ${humanizedResponse.messages.length} mensajes`);

                  // Send each message with humanized timing
                  const whatsappInstance = await storage.getEvolutionWhatsappInstance(assistantId);
                  if (whatsappInstance && whatsappInstance.apiKey) {
                    for (let i = 0; i < humanizedResponse.messages.length; i++) {
                      const messageText = humanizedResponse.messages[i];
                      
                      // Calculate delay for this message
                      const messageDelay = i === 0 ? 1000 : (responseDelaySeconds * 1000);
                      
                      // Wait before sending (except for first message)
                      if (i > 0) {
                        await new Promise(resolve => setTimeout(resolve, messageDelay));
                      }

                      // Create message in database
                      const aiMessage = await storage.createMessage({
                        conversationId: conversation.id,
                        content: messageText,
                        sender: 'ai',
                        messageType: 'text',
                        metadata: { 
                          whatsapp: true,
                          platform: 'whatsapp',
                          aiGenerated: true,
                          humanized: true,
                          messageIndex: i + 1,
                          totalMessages: humanizedResponse.messages.length,
                          processingTime: Date.now() - startTime
                        }
                      });

                      // Broadcast to dashboard
                      broadcastToConversation(conversation.id, {
                        type: 'new_message',
                        conversationId: conversation.id,
                        sessionId: conversation.sessionId,
                        message: {
                          id: aiMessage.id,
                          content: messageText,
                          sender: 'ai',
                          timestamp: aiMessage.timestamp,
                          platform: 'whatsapp'
                        }
                      });

                      // Send to WhatsApp
                      try {
                        const sendMessageResponse = await fetch(`${whatsappInstance.evolutionApiUrl}/message/sendText/${whatsappInstance.instanceName}`, {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            'apikey': whatsappInstance.apiKey
                          },
                          body: JSON.stringify({
                            number: from,
                            text: messageText,
                            delay: messageDelay
                          }),
                          timeout: 10000
                        });

                        if (sendMessageResponse.ok) {
                          console.log(`✅ Mensaje humanizado ${i + 1}/${humanizedResponse.messages.length} enviado a WhatsApp`);
                        } else {
                          console.error(`❌ Error enviando mensaje ${i + 1} a WhatsApp:`, sendMessageResponse.status);
                        }
                      } catch (sendError) {
                        console.error(`❌ Error enviando mensaje ${i + 1} a WhatsApp:`, sendError);
                      }
                    }
                  }
                } catch (splitError) {
                  console.error('❌ Error dividiendo respuesta:', splitError);
                  // Fallback to single message
                  const aiMessage = await storage.createMessage({
                    conversationId: conversation.id,
                    content: aiResponseContent,
                    sender: 'ai',
                    messageType: 'text',
                    metadata: { 
                      whatsapp: true,
                      platform: 'whatsapp',
                      aiGenerated: true,
                      processingTime: Date.now() - startTime
                    }
                  });

                  // Send single message to WhatsApp
                  const whatsappInstance = await storage.getEvolutionWhatsappInstance(assistantId);
                  if (whatsappInstance && whatsappInstance.apiKey) {
                    await fetch(`${whatsappInstance.evolutionApiUrl}/message/sendText/${whatsappInstance.instanceName}`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        'apikey': whatsappInstance.apiKey
                      },
                      body: JSON.stringify({
                        number: from,
                        text: aiResponseContent,
                        delay: 1000
                      })
                    });
                  }
                }
              } else {
                // Single message response
                console.log('📤 Enviando respuesta única a WhatsApp');
                
                const aiMessage = await storage.createMessage({
                  conversationId: conversation.id,
                  content: aiResponseContent,
                  sender: 'ai',
                  messageType: 'text',
                  metadata: { 
                    whatsapp: true,
                    platform: 'whatsapp',
                    aiGenerated: true,
                    processingTime: Date.now() - startTime
                  }
                });

                // Broadcast AI response
                broadcastToConversation(conversation.id, {
                  type: 'new_message',
                  conversationId: conversation.id,
                  sessionId: conversation.sessionId,
                  message: {
                    id: aiMessage.id,
                    content: aiResponseContent,
                    sender: 'ai',
                    timestamp: aiMessage.timestamp,
                    platform: 'whatsapp'
                  }
                });

                // Send response back to WhatsApp
                const whatsappInstance = await storage.getEvolutionWhatsappInstance(assistantId);
                if (whatsappInstance && whatsappInstance.apiKey) {
                  try {
                    const sendMessageResponse = await fetch(`${whatsappInstance.evolutionApiUrl}/message/sendText/${whatsappInstance.instanceName}`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        'apikey': whatsappInstance.apiKey
                      },
                      body: JSON.stringify({
                        number: from,
                        text: aiResponseContent,
                        delay: responseDelaySeconds * 1000 // Apply widget delay setting
                      }),
                      timeout: 10000
                    });

                    if (sendMessageResponse.ok) {
                      console.log('✅ AI response sent to WhatsApp successfully');
                    } else {
                      console.error('❌ Failed to send AI response to WhatsApp:', sendMessageResponse.status);
                    }
                  } catch (sendError) {
                    console.error('❌ Error sending AI response to WhatsApp:', sendError);
                  }
                }
              }
            }
          } else {
            console.error('❌ AI assistant webhook failed:', aiResponse.status, await aiResponse.text());
          }
        } catch (aiError) {
          console.error('❌ Error processing message with AI:', aiError);
        }
      } else {
        console.log('⚠️ No AI assistant configured for this WhatsApp instance');
      }
    } catch (error) {
      console.error('❌ Error in processWithAI:', error);
    }
  }

  // WhatsApp Business API Coexistence Routes
  app.post('/api/assistants/:id/whatsapp/coexistence/setup', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.id);
      const { accessToken, wabaId, phoneNumberId, businessDisplayName, phoneNumber } = req.body;

      if (!accessToken || !wabaId || !phoneNumberId) {
        return res.status(400).json({
          message: "Access Token, WABA ID y Phone Number ID son requeridos"
        });
      }

      // Test WhatsApp Business API credentials
      const testResponse = await fetch(`https://graph.facebook.com/v18.0/${phoneNumberId}`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });

      if (!testResponse.ok) {
        return res.status(400).json({
          message: "Credenciales de WhatsApp Business API inválidas"
        });
      }

      const phoneData = await testResponse.json();
      const existingInstance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (existingInstance) {
        await storage.updateEvolutionWhatsappInstance(existingInstance.id, {
          accessToken,
          wabaId,
          phoneNumberId,
          businessDisplayName: businessDisplayName || phoneData.display_phone_number,
          phoneNumber: phoneNumber || phoneData.display_phone_number,
          connectionStatus: 'connected',
          integrationType: 'whatsapp-business',
          lastConnectionAt: new Date()
        });
      } else {
        await storage.createEvolutionWhatsappInstance({
          assistantId,
          accessToken,
          wabaId,
          phoneNumberId,
          businessDisplayName: businessDisplayName || phoneData.display_phone_number,
          phoneNumber: phoneNumber || phoneData.display_phone_number,
          connectionStatus: 'connected',
          integrationType: 'whatsapp-business',
          isActive: true,
          lastConnectionAt: new Date()
        });
      }

      // Configure webhook
      try {
        await fetch(`https://graph.facebook.com/v18.0/${wabaId}/subscribed_apps`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            subscribed_fields: ['messages', 'message_echoes', 'message_reads', 'message_deliveries']
          })
        });
      } catch (error) {
        console.warn('⚠️ Webhook setup will be configured manually');
      }

      res.json({
        message: "WhatsApp Business API configurado exitosamente",
        phoneNumber: phoneData.display_phone_number,
        status: 'connected'
      });

    } catch (error) {
      console.error('❌ WhatsApp Business API setup error:', error);
      res.status(500).json({
        message: "Error interno al configurar WhatsApp Business API"
      });
    }
  });

  app.get('/api/assistants/:id/whatsapp/coexistence/status', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.id);
      const instance = await storage.getEvolutionWhatsappInstance(assistantId);

      if (!instance || instance.integrationType !== 'whatsapp-business') {
        return res.json({ connected: false });
      }

      res.json({
        connected: instance.connectionStatus === 'connected',
        config: {
          wabaId: instance.wabaId,
          phoneNumberId: instance.phoneNumberId,
          phoneNumber: instance.phoneNumber,
          businessDisplayName: instance.businessDisplayName
        }
      });

    } catch (error) {
      console.error('❌ Status check error:', error);
      res.status(500).json({ message: "Error al verificar estado" });
    }
  });

  // WhatsApp Business API webhook endpoint
  app.post('/api/webhook/whatsapp-business/:assistantId', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      console.log('📱 WhatsApp Business webhook:', JSON.stringify(req.body, null, 2));

      const { entry } = req.body;
      if (!entry || !entry[0] || !entry[0].changes || !entry[0].changes[0]) {
        return res.status(200).json({ success: true });
      }

      const webhook_data = entry[0].changes[0].value;
      
      if (webhook_data.messages && webhook_data.messages.length > 0) {
        const message = webhook_data.messages[0];
        const contact = webhook_data.contacts ? webhook_data.contacts[0] : null;
        
        const fromNumber = message.from;
        const userName = contact?.profile?.name || fromNumber;
        
        let messageContent = '';
        let messageType = 'text';
        
        if (message.type === 'text') {
          messageContent = message.text.body;
        } else if (message.type === 'image') {
          messageContent = `[Imagen] ${message.image.caption || ''}`;
          messageType = 'image';
        } else if (message.type === 'document') {
          messageContent = `[Documento] ${message.document.filename || 'archivo'}`;
          messageType = 'document';
        } else if (message.type === 'audio') {
          messageContent = '[Mensaje de voz]';
          messageType = 'audio';
        }

        let conversation = await storage.getConversationBySessionId(assistantId, fromNumber + '-' + assistantId);
        
        if (!conversation) {
          conversation = await storage.createConversation({
            assistantId,
            sessionId: fromNumber + '-' + assistantId,
            status: 'active'
          });
        }

        const userMessage = await storage.createMessage({
          conversationId: conversation.id,
          content: messageContent,
          sender: 'user',
          messageType,
          metadata: JSON.stringify({
            whatsapp_message_id: message.id,
            from: fromNumber,
            timestamp: message.timestamp
          })
        });

        broadcastToConversation(conversation.id, {
          type: 'message',
          message: userMessage,
          conversation: { ...conversation, userName, platform: 'whatsapp-business' }
        });

        if (conversation.isHumanTaken) {
          console.log('🤖 Conversation under human control, skipping AI');
          return res.status(200).json({ success: true });
        }

        const assistant = await storage.getAssistant(assistantId);
        if (assistant && assistant.n8nWebhookUrl) {
          try {
            await fetch(assistant.n8nWebhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message: messageContent,
                from: fromNumber,
                userName,
                conversationId: conversation.id,
                platform: 'whatsapp-business'
              })
            });
          } catch (error) {
            console.error('❌ Error sending to assistant webhook:', error);
          }
        }
      }

      res.status(200).json({ success: true });

    } catch (error) {
      console.error('❌ WhatsApp Business webhook error:', error);
      res.status(500).json({ error: 'Webhook processing failed' });
    }
  });

  // Webhook verification for WhatsApp Business API
  app.get('/api/webhook/whatsapp-business/:assistantId', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'chatbridge-verify-token';

    if (mode && token) {
      if (mode === 'subscribe' && token === VERIFY_TOKEN) {
        console.log('✅ WhatsApp Business webhook verified');
        res.status(200).send(challenge);
      } else {
        res.sendStatus(403);
      }
    } else {
      res.sendStatus(400);
    }
  });

  // Process Facebook Auth Response for WhatsApp Business
  app.post('/api/assistants/:assistantId/whatsapp/coexistence/process-auth', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const { accessToken, businessDisplayName, authResponse } = req.body;

      if (!accessToken) {
        return res.status(400).json({ message: "Access Token es requerido" });
      }

      console.log('🔧 Processing Facebook auth for assistant', assistantId);

      // Use the Facebook access token to get WhatsApp Business Account info
      const metaApiUrl = `https://graph.facebook.com/v18.0/me/businesses?access_token=${accessToken}`;
      
      try {
        const metaResponse = await fetch(metaApiUrl);
        const metaData = await metaResponse.json();
        
        console.log('📱 Meta API Response:', metaData);

        if (metaData.error) {
          throw new Error(`Meta API Error: ${metaData.error.message}`);
        }

        // Extract business info (simplified for now)
        const businesses = metaData.data || [];
        const firstBusiness = businesses[0];

        // Create WhatsApp Business instance with real data
        const instanceData = {
          assistantId,
          integrationType: 'whatsapp-business' as const,
          accessToken: accessToken,
          wabaId: firstBusiness?.id || 'pending-setup',
          phoneNumberId: 'pending-setup',
          businessDisplayName: businessDisplayName || firstBusiness?.name || 'Mi Negocio',
          phoneNumber: 'pending-setup',
          connectionStatus: 'connected' as const,
          instanceName: `whatsapp-business-${assistantId}`,
          displayName: businessDisplayName || 'WhatsApp Business',
          lastConnectionAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date()
        };

        await storage.createEvolutionWhatsappInstance(instanceData);

        console.log('✅ WhatsApp Business API configured via Facebook SDK');

        res.json({
          success: true,
          message: "WhatsApp Business API configurado exitosamente",
          config: {
            phoneNumber: instanceData.phoneNumber,
            businessDisplayName: instanceData.businessDisplayName,
            wabaId: instanceData.wabaId,
            phoneNumberId: instanceData.phoneNumberId
          }
        });

      } catch (metaError: any) {
        console.error('❌ Meta API Error:', metaError);
        res.status(400).json({ 
          message: `Error con Meta API: ${metaError.message}` 
        });
      }

    } catch (error: any) {
      console.error('❌ Process auth error:', error);
      res.status(500).json({ message: "Error interno al procesar autorización" });
    }
  });

  // WhatsApp Business API Setup/Configuration
  app.post('/api/assistants/:assistantId/whatsapp/coexistence/setup', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const { accessToken, wabaId, phoneNumberId, businessDisplayName, phoneNumber } = req.body;

      if (!accessToken || !wabaId || !phoneNumberId) {
        return res.status(400).json({ message: "Faltan datos requeridos: Access Token, WABA ID y Phone Number ID" });
      }

      // Create or update WhatsApp Business instance
      const instanceData = {
        assistantId,
        integrationType: 'whatsapp-business' as const,
        accessToken,
        wabaId,
        phoneNumberId,
        businessDisplayName: businessDisplayName || 'Mi Negocio',
        phoneNumber: phoneNumber || '',
        connectionStatus: 'connected' as const,
        instanceName: `whatsapp-business-${assistantId}`,
        displayName: businessDisplayName || 'WhatsApp Business',
        lastConnectionAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.createEvolutionWhatsappInstance(instanceData);

      console.log('✅ WhatsApp Business API configured for assistant', assistantId);

      res.json({
        success: true,
        message: "WhatsApp Business API configurado exitosamente"
      });

    } catch (error) {
      console.error('❌ WhatsApp Business API setup error:', error);
      res.status(500).json({ message: "Error interno al configurar WhatsApp Business API" });
    }
  });

  // Check WhatsApp Business API status
  app.get('/api/assistants/:assistantId/whatsapp/coexistence/status', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      
      const instance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (instance && instance.integrationType === 'whatsapp-business' && instance.accessToken) {
        res.json({
          connected: true,
          config: {
            phoneNumber: instance.phoneNumber || 'No configurado',
            businessDisplayName: instance.businessDisplayName || 'Mi Negocio',
            wabaId: instance.wabaId,
            phoneNumberId: instance.phoneNumberId
          }
        });
      } else {
        res.json({
          connected: false
        });
      }

    } catch (error) {
      console.error('❌ WhatsApp status check error:', error);
      res.status(500).json({ message: "Error interno al verificar estado" });
    }
  });

  // Send message via WhatsApp Business API
  app.post('/api/assistants/:assistantId/whatsapp/business/send', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const { to, message } = req.body;

      if (!to || !message) {
        return res.status(400).json({ message: "Destinatario y mensaje son requeridos" });
      }

      const instance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (!instance || instance.integrationType !== 'whatsapp-business' || !instance.accessToken) {
        return res.status(404).json({ message: "WhatsApp Business API no configurado" });
      }

      const messageData = {
        messaging_product: "whatsapp",
        to: to,
        text: { body: message }
      };

      const response = await fetch(`https://graph.facebook.com/v18.0/${instance.phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${instance.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(messageData)
      });

      if (!response.ok) {
        const error = await response.json();
        console.error('❌ WhatsApp send error:', error);
        return res.status(400).json({ message: "Error al enviar mensaje via WhatsApp Business API" });
      }

      const result = await response.json();
      console.log('✅ WhatsApp message sent:', result);

      res.json({
        success: true,
        messageId: result.messages[0].id,
        message: "Mensaje enviado exitosamente"
      });

    } catch (error) {
      console.error('❌ WhatsApp send message error:', error);
      res.status(500).json({ message: "Error interno al enviar mensaje" });
    }
  });

  // Evolution API WhatsApp Integration Routes (Legacy)
  
  // Get Evolution WhatsApp Instance for assistant
  app.get("/api/assistants/:assistantId/whatsapp", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const instance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (!instance) {
        return res.status(404).json({ message: "WhatsApp instance not found" });
      }
      
      // Don't expose sensitive API keys in response
      const { apiKey, ...publicInstance } = instance;
      res.json(publicInstance);
    } catch (error) {
      console.error("Error fetching WhatsApp instance:", error);
      res.status(500).json({ message: "Error fetching WhatsApp instance" });
    }
  });

  // Create/Update Evolution WhatsApp Instance - Optimized
  app.post("/api/assistants/:assistantId/whatsapp", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      
      if (!assistantId || isNaN(assistantId)) {
        return res.status(400).json({ message: "ID de asistente inválido" });
      }

      const {
        instanceName,
        instanceId,
        evolutionApiUrl,
        phoneNumber,
        displayName,
        qrCode,
        connectionStatus,
        webhookUrl,
        webhookToken
      } = req.body;

      // Enhanced validation
      if (!instanceName || !evolutionApiUrl) {
        return res.status(400).json({ 
          message: "Campos requeridos: instanceName y evolutionApiUrl son obligatorios" 
        });
      }

      // Validate instance name format
      const instanceNameRegex = /^[a-z0-9-]+$/;
      if (!instanceNameRegex.test(instanceName) || instanceName.length > 20) {
        return res.status(400).json({
          message: "El nombre de instancia debe contener solo letras minúsculas, números y guiones, máximo 20 caracteres"
        });
      }

      // Get API key from environment with fallback to your configured key
      const actualApiKey = process.env.EVOLUTION_API_KEY || process.env.VITE_EVOLUTION_API_KEY || 'B6D5F7E3-C4A2-4B1D-9E8F-A7C6D5E4F3B2';

      if (!actualApiKey) {
        console.error('❌ EVOLUTION_API_KEY not found in environment variables');
        return res.status(500).json({ 
          message: "EVOLUTION_API_KEY no está configurada en las variables de entorno del servidor. Contacta al administrador." 
        });
      }

      console.log('🚀 Starting optimized WhatsApp instance creation for assistant:', assistantId);
      console.log('📋 Instance details:', {
        instanceName,
        evolutionApiUrl: evolutionApiUrl.substring(0, 50) + '...',
        displayName: displayName || 'Auto-generated',
        webhookUrl: webhookUrl?.substring(0, 50) + '...'
      });

      let actualQrCode = qrCode;
      let actualConnectionStatus = connectionStatus || "connecting";
      let retryCount = 0;
      const maxRetries = 3;
      
      // Evolution API integration with retry logic
      while (retryCount < maxRetries) {
        try {
          console.log(`🔄 Attempt ${retryCount + 1}/${maxRetries} - Verifying Evolution API connection...`);
          
          // Test Evolution API connection
          const testResponse = await fetch(`${evolutionApiUrl}/instance/fetchInstances`, {
            method: 'GET',
            headers: {
              'apikey': actualApiKey
            },
            timeout: 10000
          });

          if (!testResponse.ok) {
            throw new Error(`Evolution API authentication failed: ${testResponse.status}`);
          }

          const instances = await testResponse.json();
          console.log('✅ Evolution API connection verified, existing instances:', instances.length);

          // Check if instance already exists in Evolution API
          const existingEvolutionInstance = instances.find((inst: any) => 
            inst.instance?.instanceName === instanceName
          );

          if (existingEvolutionInstance) {
            console.log('🔍 Found existing Evolution instance, attempting to connect...');
            
            // Try to connect to existing instance
            const connectResponse = await fetch(`${evolutionApiUrl}/instance/connect/${instanceName}`, {
              method: 'GET',
              headers: { 'apikey': actualApiKey },
              timeout: 15000
            });

            if (connectResponse.ok) {
              const connectResult = await connectResponse.json();
              console.log('🔗 Connected to existing instance successfully');
              
              // Extract QR code
              actualQrCode = connectResult.base64 || connectResult.qrcode?.base64 || connectResult.qr;
              actualConnectionStatus = actualQrCode ? "connecting" : "connected";
              break;
            }
          }

          // Create new instance if not exists or connection failed
          console.log('📞 Creating new Evolution API instance...');
          const createInstancePayload = {
            instanceName: instanceName,
            integration: "WHATSAPP-BAILEYS",
            qrcode: true,
            webhook: {
              url: webhookUrl,
              webhook_by_events: true,
              webhook_base64: false,
              events: [
                "QRCODE_UPDATED", 
                "MESSAGES_UPSERT",
                "CONNECTION_UPDATE",
                "SEND_MESSAGE",
                "MESSAGES_UPDATE",
                "MESSAGE_RECEIVED"
              ]
            },
            settings: {
              rejectCall: false,
              msgCall: "Lo siento, no puedo recibir llamadas en este momento.",
              groupsIgnore: true,
              alwaysOnline: true,
              readMessages: false,
              readStatus: false,
              syncFullHistory: false
            }
          };

          // Only add number and business info if phoneNumber is provided and valid
          if (phoneNumber && phoneNumber.match(/^\d+[\.\@\w-]+/)) {
            createInstancePayload.number = phoneNumber;
            createInstancePayload.business = {
              description: displayName || instanceName,
              category: "BUSINESS",
              email: `${instanceName}@chatbridge.com`
            };
          }

          const createInstanceResponse = await fetch(`${evolutionApiUrl}/instance/create`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': actualApiKey
            },
            body: JSON.stringify(createInstancePayload),
            timeout: 15000
          });

          if (!createInstanceResponse.ok) {
            const errorText = await createInstanceResponse.text();
            throw new Error(`Failed to create instance: ${createInstanceResponse.status} - ${errorText}`);
          }

          const instanceResult = await createInstanceResponse.json();
          console.log('✅ Evolution API instance created:', instanceResult.instance?.instanceName || 'Success');

          // Wait for instance initialization
          console.log('⏳ Waiting for instance initialization...');
          await new Promise(resolve => setTimeout(resolve, 3000));

          // Get connection state and QR code
          console.log('🔗 Getting connection state and QR code...');
          const connectResponse = await fetch(`${evolutionApiUrl}/instance/connect/${instanceName}`, {
            method: 'GET',
            headers: { 'apikey': actualApiKey },
            timeout: 15000
          });

          if (connectResponse.ok) {
            const connectResult = await connectResponse.json();
            console.log('📱 Connect response received');
            
            // Extract QR code from various possible fields
            actualQrCode = connectResult.base64 || 
                          connectResult.qrcode?.base64 || 
                          connectResult.qr ||
                          connectResult.instance?.qrcode?.base64;
            
            if (actualQrCode) {
              actualConnectionStatus = "connecting";
              console.log('✅ QR Code obtained successfully');
              break;
            } else {
              console.log('⚠️ No QR code in response, will retry connection...');
              actualConnectionStatus = "connecting";
            }
          } else {
            throw new Error(`Failed to connect instance: ${connectResponse.status}`);
          }

          break; // Success, exit retry loop

        } catch (evolutionError) {
          retryCount++;
          console.error(`❌ Evolution API attempt ${retryCount} failed:`, evolutionError);
          
          if (retryCount >= maxRetries) {
            console.error('❌ All Evolution API attempts failed');
            actualConnectionStatus = "error";
            break;
          }
          
          // Wait before retry
          await new Promise(resolve => setTimeout(resolve, 2000 * retryCount));
        }
      }

      // Database operations
      const existingInstance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      const instanceData = {
        instanceName,
        instanceId: instanceId || instanceName,
        apiKey: actualApiKey,
        evolutionApiUrl,
        phoneNumber,
        displayName: displayName || instanceName,
        qrCode: actualQrCode,
        connectionStatus: actualConnectionStatus,
        webhookUrl,
        webhookToken: webhookToken || crypto.randomUUID(),
        lastConnectionAt: new Date()
      };

      let instance;
      if (existingInstance) {
        console.log('🔄 Updating existing database instance...');
        instance = await storage.updateEvolutionWhatsappInstance(existingInstance.id, instanceData);
      } else {
        console.log('➕ Creating new database instance...');
        instance = await storage.createEvolutionWhatsappInstance({
          assistantId,
          ...instanceData
        });
      }

      if (!instance) {
        throw new Error('Failed to create/update WhatsApp instance in database');
      }

      console.log('✅ WhatsApp instance operation completed successfully:', {
        id: instance.id,
        status: instance.connectionStatus,
        hasQR: !!instance.qrCode
      });

      // Return response without sensitive data
      const { apiKey: _, ...publicInstance } = instance;
      
      res.json({
        ...publicInstance,
        message: actualConnectionStatus === "error" 
          ? "Instancia creada pero con errores de conexión. Intenta refrescar el código QR."
          : "Instancia configurada exitosamente"
      });

    } catch (error) {
      console.error("❌ Critical error in WhatsApp instance creation:", error);
      res.status(500).json({ 
        message: "Error al configurar la instancia de WhatsApp", 
        details: error instanceof Error ? error.message : String(error),
        suggestion: "Verifica que Evolution API esté funcionando correctamente y que la clave de API sea válida"
      });
    }
  });

  // Delete Evolution WhatsApp Instance
  app.delete("/api/assistants/:assistantId/whatsapp", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const instance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (!instance) {
        return res.status(404).json({ message: "WhatsApp instance not found" });
      }

      // Try to delete from Evolution API first
      try {
        if (instance.instanceName) {
          const deleteResponse = await fetch(`${instance.evolutionApiUrl}/instance/delete/${instance.instanceName}`, {
            method: 'DELETE',
            headers: {
              'apikey': instance.apiKey || ''
            }
          });
          
          if (deleteResponse.ok) {
            console.log('Evolution API instance deleted successfully');
          } else {
            console.log('Evolution API instance deletion failed, but continuing with database cleanup');
          }
        }
      } catch (evolutionError) {
        console.error('Evolution API deletion error (continuing anyway):', evolutionError);
      }
      
      // Always delete from database regardless of Evolution API result
      await storage.deleteEvolutionWhatsappInstance(instance.id);
      res.json({ message: "WhatsApp instance deleted successfully" });
    } catch (error) {
      console.error("Error deleting WhatsApp instance:", error);
      res.status(500).json({ message: "Error deleting WhatsApp instance" });
    }
  });

  // Refresh QR Code for Evolution WhatsApp Instance - Optimized
  app.post("/api/assistants/:assistantId/whatsapp/qr", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const instance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (!instance) {
        return res.status(404).json({ 
          message: "Instancia de WhatsApp no encontrada",
          code: "INSTANCE_NOT_FOUND"
        });
      }

      // Rate limiting check - no more than 1 refresh every 10 seconds per instance
      const lastUpdate = instance.lastConnectionAt ? new Date(instance.lastConnectionAt) : null;
      const timeSinceLastUpdate = lastUpdate ? Date.now() - lastUpdate.getTime() : 0;
      
      if (timeSinceLastUpdate < 10000) {
        const waitTime = Math.ceil((10000 - timeSinceLastUpdate) / 1000);
        return res.status(429).json({ 
          message: `Por favor espera ${waitTime} segundos antes de refrescar nuevamente`,
          code: "RATE_LIMITED",
          waitTime
        });
      }

      console.log('🔄 Starting optimized QR refresh for instance:', instance.instanceName);
      
      let newQRCode = null;
      let newConnectionStatus = 'connecting';
      let errorDetails = null;
      
      try {
        // Step 1: Check current instance status
        console.log('🔍 Checking current instance status...');
        const statusResponse = await fetch(`${instance.evolutionApiUrl}/instance/connectionState/${instance.instanceName}`, {
          method: 'GET',
          headers: { 'apikey': instance.apiKey || '' },
          timeout: 10000
        });

        if (statusResponse.ok) {
          const statusResult = await statusResponse.json();
          console.log('📊 Current status:', statusResult.state);
          
          // If already connected, no need for QR
          if (statusResult.state === 'open') {
            const updatedInstance = await storage.updateEvolutionWhatsappInstance(instance.id, {
              connectionStatus: 'connected',
              lastConnectionAt: new Date()
            });
            
            const { apiKey: _, ...publicInstance } = updatedInstance!;
            return res.json({
              ...publicInstance,
              message: "WhatsApp ya está conectado",
              code: "ALREADY_CONNECTED"
            });
          }
        }

        // Step 2: Try to get fresh QR code
        console.log('📱 Requesting fresh QR code...');
        const connectResponse = await fetch(`${instance.evolutionApiUrl}/instance/connect/${instance.instanceName}`, {
          method: 'GET',
          headers: { 'apikey': instance.apiKey || '' },
          timeout: 15000
        });

        if (connectResponse.ok) {
          const connectResult = await connectResponse.json();
          console.log('✅ Connect response received');
          
          // Try multiple QR code fields
          newQRCode = connectResult.base64 || 
                     connectResult.qrcode?.base64 || 
                     connectResult.qr ||
                     connectResult.instance?.qrcode?.base64;
          
          if (newQRCode) {
            console.log('✅ QR Code obtained successfully');
            newConnectionStatus = 'connecting';
          } else {
            console.log('⚠️ No QR code in response, attempting instance restart...');
            
            // Step 3: Force QR generation by restarting instance
            try {
              console.log('🔄 Restarting instance to force QR generation...');
              
              // Logout first
              const logoutResponse = await fetch(`${instance.evolutionApiUrl}/instance/logout/${instance.instanceName}`, {
                method: 'DELETE',
                headers: { 'apikey': instance.apiKey || '' },
                timeout: 10000
              });
              
              if (logoutResponse.ok) {
                console.log('✅ Instance logged out successfully');
                
                // Wait for logout to complete
                await new Promise(resolve => setTimeout(resolve, 3000));
                
                // Reconnect
                const reconnectResponse = await fetch(`${instance.evolutionApiUrl}/instance/connect/${instance.instanceName}`, {
                  method: 'GET',
                  headers: { 'apikey': instance.apiKey || '' },
                  timeout: 15000
                });
                
                if (reconnectResponse.ok) {
                  const reconnectResult = await reconnectResponse.json();
                  newQRCode = reconnectResult.base64 || 
                             reconnectResult.qrcode?.base64 || 
                             reconnectResult.qr;
                  
                  if (newQRCode) {
                    console.log('✅ QR Code obtained after instance restart');
                    newConnectionStatus = 'connecting';
                  }
                }
              }
            } catch (restartError) {
              console.log('⚠️ Instance restart failed:', restartError);
              errorDetails = 'Failed to restart instance for QR generation';
            }
          }
        } else {
          const errorText = await connectResponse.text();
          console.log('❌ Evolution API connect failed:', connectResponse.status, errorText);
          
          // Handle specific error cases
          if (connectResponse.status === 404) {
            console.log('🗑️ Instance not found in Evolution API, cleaning up...');
            await storage.deleteEvolutionWhatsappInstance(instance.id);
            return res.status(404).json({ 
              message: "La instancia no existe en Evolution API. La configuración ha sido eliminada.",
              code: "INSTANCE_DELETED",
              deleted: true
            });
          } else if (connectResponse.status === 401) {
            newConnectionStatus = 'error';
            errorDetails = 'API key inválida o expirada';
          } else if (connectResponse.status >= 500) {
            newConnectionStatus = 'error';
            errorDetails = 'Error del servidor Evolution API';
          } else {
            newConnectionStatus = 'error';
            errorDetails = `Error de conexión: ${connectResponse.status}`;
          }
        }

      } catch (evolutionError) {
        console.error('❌ Evolution API error during QR refresh:', evolutionError);
        newConnectionStatus = 'error';
        errorDetails = evolutionError instanceof Error ? evolutionError.message : 'Error desconocido';
      }

      // Update instance in database
      const updateData: any = {
        connectionStatus: newConnectionStatus,
        lastConnectionAt: new Date()
      };

      if (newQRCode) {
        updateData.qrCode = newQRCode;
      }

      const updatedInstance = await storage.updateEvolutionWhatsappInstance(instance.id, updateData);

      if (!updatedInstance) {
        throw new Error('Failed to update WhatsApp instance');
      }

      // Prepare response
      const { apiKey: _, ...publicInstance } = updatedInstance;
      
      const response: any = {
        ...publicInstance,
        refreshedAt: new Date().toISOString()
      };

      if (newQRCode) {
        response.message = "Código QR actualizado exitosamente";
        response.code = "QR_REFRESHED";
      } else if (newConnectionStatus === 'error') {
        response.message = errorDetails || "Error al generar código QR";
        response.code = "QR_REFRESH_FAILED";
        response.suggestion = "Verifica la configuración de Evolution API o intenta nuevamente en unos minutos";
      } else {
        response.message = "QR en proceso de generación";
        response.code = "QR_GENERATING";
        response.suggestion = "El código QR aparecerá automáticamente cuando esté listo";
      }

      console.log('✅ QR refresh operation completed:', {
        status: newConnectionStatus,
        hasQR: !!newQRCode,
        error: errorDetails
      });

      res.json(response);

    } catch (error) {
      console.error("❌ Critical error during QR refresh:", error);
      res.status(500).json({ 
        message: "Error interno al refrescar código QR",
        code: "INTERNAL_ERROR",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Check WhatsApp Instance Status
  app.get("/api/assistants/:assistantId/whatsapp/status", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const instance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (!instance) {
        return res.status(404).json({ message: "WhatsApp instance not found" });
      }

      // Check status with Evolution API
      try {
        const statusResponse = await fetch(`${instance.evolutionApiUrl}/instance/connectionState/${instance.instanceName}`, {
          method: 'GET',
          headers: {
            'apikey': instance.apiKey || ''
          }
        });

        if (statusResponse.ok) {
          const statusResult = await statusResponse.json();
          console.log('Evolution API status result:', statusResult);
          
          // Update connection status based on Evolution API response
          let newStatus = 'connecting';
          if (statusResult.state === 'open') {
            newStatus = 'connected';
          } else if (statusResult.state === 'close') {
            newStatus = 'disconnected';
          }
          
          // Update database with current status
          const updatedInstance = await storage.updateEvolutionWhatsappInstance(instance.id, {
            connectionStatus: newStatus,
            lastConnectionAt: new Date()
          });

          if (!updatedInstance) {
            throw new Error('Failed to update instance status');
          }
          const { apiKey: _, ...publicInstance } = updatedInstance;
          res.json(publicInstance);
        } else {
          console.log('Evolution API status check failed:', await statusResponse.text());
          res.json({
            ...instance,
            connectionStatus: 'error',
            apiKey: undefined
          });
        }
      } catch (evolutionError) {
        console.error('Evolution API status error:', evolutionError);
        res.json({
          ...instance,
          connectionStatus: 'error',
          apiKey: undefined
        });
      }
    } catch (error) {
      console.error("Error checking WhatsApp instance status:", error);
      res.status(500).json({ message: "Error checking WhatsApp instance status" });
    }
  });

  // Get social media integrations for assistant
  app.get("/api/assistants/:assistantId/social-media", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const integrations = await storage.getSocialMediaIntegrations(assistantId);
      
      // Don't expose sensitive tokens
      const publicIntegrations = integrations.map(({ accessToken, refreshToken, ...integration }) => integration);
      res.json(publicIntegrations);
    } catch (error) {
      console.error("Error fetching social media integrations:", error);
      res.status(500).json({ message: "Error fetching social media integrations" });
    }
  });

  // Create social media integration
  app.post("/api/assistants/:assistantId/social-media", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const {
        platform,
        platformAccountId,
        accessToken,
        refreshToken,
        pageId,
        pageName,
        configuration
      } = req.body;

      const integration = await storage.createSocialMediaIntegration({
        assistantId,
        platform,
        platformAccountId,
        accessToken,
        refreshToken,
        pageId,
        pageName,
        configuration,
        status: "active"
      });

      // Don't expose sensitive tokens
      const { accessToken: _, refreshToken: __, ...publicIntegration } = integration;
      res.json(publicIntegration);
    } catch (error) {
      console.error("Error creating social media integration:", error);
      res.status(500).json({ message: "Error creating social media integration" });
    }
  });

  // Update social media integration
  app.put("/api/social-media/:integrationId", async (req, res) => {
    try {
      const integrationId = parseInt(req.params.integrationId);
      const updates = req.body;

      const integration = await storage.updateSocialMediaIntegration(integrationId, updates);
      
      // Don't expose sensitive tokens
      const { accessToken, refreshToken, ...publicIntegration } = integration;
      res.json(publicIntegration);
    } catch (error) {
      console.error("Error updating social media integration:", error);
      res.status(500).json({ message: "Error updating social media integration" });
    }
  });

  // Delete social media integration
  app.delete("/api/social-media/:integrationId", async (req, res) => {
    try {
      const integrationId = parseInt(req.params.integrationId);
      await storage.deleteSocialMediaIntegration(integrationId);
      res.json({ message: "Social media integration deleted successfully" });
    } catch (error) {
      console.error("Error deleting social media integration:", error);
      res.status(500).json({ message: "Error deleting social media integration" });
    }
  });

  // Facebook Messenger Webhook
  app.get('/api/webhook/facebook-messenger/:assistantId', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const mode = req.query['hub.mode'];
      const token = req.query['hub.verify_token'];
      const challenge = req.query['hub.challenge'];

      console.log('📱 Facebook Messenger webhook verification:', { assistantId, mode, token, challenge });

      if (mode && token) {
        // Get the integration to check the verify token
        const integration = await storage.getSocialMediaIntegration('facebook_messenger', assistantId);
        
        if (!integration) {
          console.log('❌ No Facebook integration found for assistant:', assistantId);
          return res.sendStatus(404);
        }

        const config = integration.configuration as any;
        const expectedToken = config?.verifyToken;

        if (mode === 'subscribe' && token === expectedToken) {
          console.log('✅ Facebook Messenger webhook verified for assistant:', assistantId);
          res.status(200).send(challenge);
        } else {
          console.log('❌ Facebook webhook verification failed - token mismatch for assistant:', assistantId);
          res.sendStatus(403);
        }
      } else {
        console.log('❌ Facebook webhook verification failed - missing parameters');
        res.sendStatus(400);
      }
    } catch (error) {
      console.error('❌ Facebook webhook verification error:', error);
      res.sendStatus(500);
    }
  });

  app.post('/api/webhook/facebook-messenger/:assistantId', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      console.log('📱 Facebook Messenger webhook received for assistant:', assistantId);
      console.log('📱 Facebook Messenger webhook body:', JSON.stringify(req.body, null, 2));

      // Quick response to Facebook
      res.status(200).json({ success: true });

      const { entry } = req.body;
      if (!entry || !Array.isArray(entry) || entry.length === 0) {
        console.log('❌ No entry data in Facebook webhook');
        return;
      }

      for (const entryItem of entry) {
        if (!entryItem.messaging || !Array.isArray(entryItem.messaging)) {
          console.log('❌ No messaging data in entry');
          continue;
        }

        for (const messaging of entryItem.messaging) {
          console.log('📨 Processing messaging event:', JSON.stringify(messaging, null, 2));

          // Skip echoes, delivery receipts, and read receipts
          if (messaging.message?.is_echo || messaging.delivery || messaging.read) {
            console.log('⚠️ Skipping echo, delivery or read receipt');
            continue;
          }

          // Only process actual messages
          if (!messaging.message || !messaging.sender) {
            console.log('⚠️ No message or sender in messaging event');
            continue;
          }

          const senderId = messaging.sender.id;
          const messageText = messaging.message.text || '[Archivo adjunto]';
          const messageId = messaging.message.mid;
          
          console.log('📩 Processing message:', { senderId, messageText, messageId });

          // Get sender profile from Facebook Graph API
          let userName = senderId;
          try {
            const integration = await storage.getSocialMediaIntegration('facebook_messenger', assistantId);
            if (integration && integration.accessToken) {
              const profileUrl = `https://graph.facebook.com/v18.0/${senderId}?fields=first_name,last_name&access_token=${integration.accessToken}`;
              const profileResponse = await fetch(profileUrl);
              const profileData = await profileResponse.json();
              if (!profileData.error && profileData.first_name) {
                userName = `${profileData.first_name} ${profileData.last_name || ''}`.trim();
              }
            }
          } catch (error) {
            console.log('Could not get sender profile:', error);
          }

          // Use Facebook page ID + sender ID as unique session
          const sessionId = `fb_${senderId}`;

          // Get or create conversation using sessionId as unique identifier
          let conversation = await storage.getConversationBySessionId(assistantId, sessionId);
          
          if (!conversation) {
            conversation = await storage.createConversation({
              assistantId,
              sessionId,
              status: 'active'
            });
            console.log('✅ Created new conversation:', conversation.id);
          }

          // Check for duplicate messages by messageId
          const existingMessages = await storage.getMessagesByConversation(conversation.id);
          const isDuplicate = existingMessages.some((msg: any) => {
            try {
              const metadata = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
              return metadata?.facebook_message_id === messageId;
            } catch {
              return false;
            }
          });

          if (isDuplicate) {
            console.log('⚠️ Duplicate message detected, skipping:', messageId);
            continue;
          }

          // Create user message
          const userMessage = await storage.createMessage({
            conversationId: conversation.id,
            content: messageText,
            sender: 'user',
            messageType: 'text',
            metadata: JSON.stringify({
              platform: 'facebook_messenger',
              senderId,
              facebook_message_id: messageId,
              timestamp: new Date().toISOString()
            })
          });

          console.log('✅ Created user message:', userMessage.id);

          // Broadcast message to dashboard
          broadcastToConversation(conversation.id, {
            type: 'new_message',
            conversationId: conversation.id,
            sessionId: conversation.sessionId,
            message: {
              id: userMessage.id,
              content: messageText,
              sender: 'user',
              timestamp: userMessage.timestamp
            }
          });

          // Check if conversation is under human control
          if (conversation.isHumanTaken) {
            console.log('📞 Conversation under human control, skipping AI processing');
            continue;
          }

          // Get assistant for webhook URL
          const assistant = await storage.getAssistant(assistantId);
          if (!assistant || !assistant.n8nWebhookUrl) {
            console.log('❌ No assistant or webhook URL found');
            continue;
          }

          // Send to N8N webhook for AI processing
          try {
            console.log('🤖 Sending to N8N webhook:', assistant.n8nWebhookUrl);
            const webhookResponse = await fetch(assistant.n8nWebhookUrl, {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                ...(assistant.n8nWebhookSecret ? { 'Authorization': `Bearer ${assistant.n8nWebhookSecret}` } : {})
              },
              body: JSON.stringify({
                message: messageText,
                user: userName,
                sessionId: sessionId,
                assistantId: assistantId,
                conversationId: conversation.id,
                platform: 'facebook_messenger',
                senderId: senderId,
                timestamp: new Date().toISOString(),
                type: "conversation",
                sender: "user"
              })
            });

            console.log('📡 N8N webhook response status:', webhookResponse.status);

            if (webhookResponse.ok) {
              const responseText = await webhookResponse.text();
              console.log('✅ N8N webhook response:', responseText);
              
              let aiResponse;
              try {
                const responseData = JSON.parse(responseText);
                aiResponse = responseData.output || responseData.message || responseText;
              } catch {
                aiResponse = responseText;
              }
              
              // Create AI response message
              const aiMessage = await storage.createMessage({
                conversationId: conversation.id,
                content: aiResponse,
                sender: 'ai',
                messageType: 'text'
              });

              // Send response back to Facebook Messenger (skip for test messages)
              if (!senderId.startsWith('test_user_')) {
                const integration = await storage.getSocialMediaIntegration('facebook_messenger', assistantId);
                if (integration && integration.accessToken) {
                  const sendUrl = `https://graph.facebook.com/v18.0/me/messages?access_token=${integration.accessToken}`;
                  
                  const fbResponse = await fetch(sendUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      recipient: { id: senderId },
                      message: { text: aiResponse }
                    })
                  });

                  if (fbResponse.ok) {
                    console.log('✅ AI response sent to Facebook Messenger');
                  } else {
                    console.log('❌ Failed to send response to Facebook:', await fbResponse.text());
                  }
                }
              } else {
                console.log('⚠️ Skipping Facebook response for test user:', senderId);
              }

              // Broadcast AI response to dashboard
              broadcastToConversation(conversation.id, {
                type: 'new_message',
                conversationId: conversation.id,
                sessionId: conversation.sessionId,
                message: {
                  id: aiMessage.id,
                  content: aiResponse,
                  sender: 'ai',
                  timestamp: aiMessage.timestamp
                }
              });
            } else {
              console.log('❌ N8N webhook failed:', await webhookResponse.text());
            }
          } catch (error) {
            console.error('❌ Error processing with AI:', error);
          }
        }
      }
    } catch (error) {
      console.error('❌ Facebook Messenger webhook error:', error);
    }
  });

  // Instagram Direct Webhook
  app.get('/api/webhook/instagram-direct/:assistantId', (req, res) => {
    // Webhook verification for Instagram Direct
    const VERIFY_TOKEN = 'chatbridge-ig-verify-token';
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode && token) {
      if (mode === 'subscribe' && token === VERIFY_TOKEN) {
        console.log('✅ Instagram Direct webhook verified');
        res.status(200).send(challenge);
      } else {
        res.sendStatus(403);
      }
    }
  });

  app.post('/api/webhook/instagram-direct/:assistantId', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      console.log('📱 Instagram Direct webhook received:', JSON.stringify(req.body, null, 2));

      const { entry } = req.body;
      if (!entry || !entry[0] || !entry[0].messaging) {
        return res.status(200).json({ success: true });
      }

      const messaging = entry[0].messaging[0];
      if (!messaging.message) {
        return res.status(200).json({ success: true });
      }

      const senderId = messaging.sender.id;
      const messageText = messaging.message.text || '[Archivo adjunto]';
      
      // Get sender profile from Instagram Graph API
      let userName = senderId;
      try {
        const integration = await storage.getSocialMediaIntegration('instagram_direct', assistantId);
        if (integration && integration.accessToken) {
          const profileUrl = `https://graph.facebook.com/v18.0/${senderId}?fields=name&access_token=${integration.accessToken}`;
          const profileResponse = await fetch(profileUrl);
          const profileData = await profileResponse.json();
          if (!profileData.error && profileData.name) {
            userName = profileData.name;
          }
        }
      } catch (error) {
        console.log('Could not get sender profile:', error);
      }

      // Get or create conversation using sessionId as unique identifier
      let conversation = await storage.getConversationBySessionId(assistantId, senderId);
      
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          sessionId: senderId,
          status: 'active'
        });
      }

      // Create user message
      const userMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: messageText,
        sender: 'user',
        messageType: 'text',
        metadata: JSON.stringify({
          platform: 'instagram_direct',
          senderId,
          timestamp: new Date().toISOString()
        })
      });

      // Broadcast message to dashboard
      broadcastToConversation(conversation.id, {
        type: 'new_message',
        message: userMessage,
        conversation: { ...conversation, userName }
      });

      // Check if conversation is under human control
      if (conversation.isHumanTaken) {
        console.log('📞 Conversation under human control, skipping AI processing');
        return res.status(200).json({ success: true });
      }

      // Get assistant for webhook URL
      const assistant = await storage.getAssistant(assistantId);
      if (!assistant || !assistant.n8nWebhookUrl) {
        console.log('❌ No assistant or webhook URL found');
        return res.status(200).json({ success: true });
      }

      // Send to N8N webhook for AI processing
      try {
        const webhookResponse = await fetch(assistant.n8nWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: messageText,
            user: userName,
            sessionId: senderId,
            assistantId: assistantId,
            conversationId: conversation.id,
            platform: 'instagram_direct',
            senderId: senderId
          })
        });

        if (webhookResponse.ok) {
          const aiResponse = await webhookResponse.text();
          
          // Create AI response message
          const aiMessage = await storage.createMessage({
            conversationId: conversation.id,
            content: aiResponse,
            sender: 'assistant',
            messageType: 'text'
          });

          // Send response back to Instagram Direct
          const integration = await storage.getSocialMediaIntegration('instagram_direct', assistantId);
          if (integration && integration.accessToken) {
            const config = integration.configuration as any;
            const sendUrl = `https://graph.facebook.com/v18.0/me/messages?access_token=${integration.accessToken}`;
            
            await fetch(sendUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                recipient: { id: senderId },
                message: { text: aiResponse }
              })
            });

            console.log('✅ AI response sent to Instagram Direct');
          }

          // Broadcast AI response to dashboard
          broadcastToConversation(conversation.id, {
            type: 'new_message',
            message: aiMessage,
            conversation: conversation
          });
        }
      } catch (error) {
        console.error('❌ Error processing with AI:', error);
      }

      res.status(200).json({ success: true });
    } catch (error) {
      console.error('❌ Instagram Direct webhook error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Handle WhatsApp Embedded Signup completion
  app.post("/api/whatsapp/embedded-signup", async (req, res) => {
    try {
      const { code, assistantId } = req.body;
      
      if (!code || !assistantId) {
        return res.status(400).json({ message: "Code and assistantId are required" });
      }

      // Here you would exchange the code for a business token with Facebook Graph API
      // For now, we'll return a success response
      // In production, implement the actual token exchange:
      /*
      const response = await fetch(`https://graph.facebook.com/v18.0/oauth/access_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: process.env.META_APP_ID,
          client_secret: process.env.META_APP_SECRET,
          code: code
        })
      });
      const tokenData = await response.json();
      */

      res.json({ 
        success: true, 
        message: "WhatsApp Embedded Signup completed successfully",
        // In production, return the actual account data
        nextSteps: "Configure your business phone number and webhook"
      });
    } catch (error) {
      console.error("Error handling WhatsApp Embedded Signup:", error);
      res.status(500).json({ message: "Error processing WhatsApp signup" });
    }
  });

  return httpServer;
}

function generateEmbedCode(assistantId: number, config: any): string {
  const embedId = crypto.randomUUID();
  const baseUrl = process.env.NODE_ENV === 'production' 
    ? 'https://your-domain.com' 
    : 'http://localhost:5000';

  return `<script>
(function() {
  var chatbridge = {
    assistantId: ${assistantId},
    config: ${JSON.stringify(config)},
    embedId: '${embedId}',
    baseUrl: '${baseUrl}'
  };

  var script = document.createElement('script');
  script.src = chatbridge.baseUrl + '/api/widget/' + chatbridge.assistantId + '/embed';
  script.async = true;
  document.head.appendChild(script);
})();
</script>`;
}

function generateWidgetHtml(assistantId: number, config: any): string {
  const themeColors = {
    blue: '#1976D2',
    green: '#00C853',
    orange: '#FF5722',
    purple: '#9C27B0'
  };

  const theme = config.theme || 'blue';
  const primaryColor = themeColors[theme as keyof typeof themeColors] || themeColors.blue;

  return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ChatBridge Widget</title>
    <style>
        body { margin: 0; font-family: Arial, sans-serif; }
        .chat-widget { 
            position: fixed; 
            bottom: 20px; 
            right: 20px; 
            width: 350px; 
            height: 500px; 
            background: white; 
            border-radius: 12px; 
            box-shadow: 0 4px 24px rgba(0,0,0,0.15); 
            z-index: 9999;
        }
        .chat-header { 
            background: ${primaryColor}; 
            color: white; 
            padding: 16px; 
            border-radius: 12px 12px 0 0; 
            font-weight: bold;
        }
        .chat-messages { 
            height: 380px; 
            padding: 16px; 
            overflow-y: auto; 
        }
        .chat-input { 
            padding: 16px; 
            border-top: 1px solid #eee; 
        }
        .chat-input input { 
            width: 100%; 
            padding: 8px; 
            border: 1px solid #ddd; 
            border-radius: 20px; 
            outline: none;
        }
    </style>
</head>
<body>
    <div class="chat-widget">
        <div class="chat-header">${config.welcomeMessage || 'Chatea con nosotros'}</div>
        <div class="chat-messages" id="messages"></div>
        <div class="chat-input">
            <input type="text" placeholder="Escribe un mensaje..." id="messageInput">
        </div>
    </div>
    <script>
        // Widget JavaScript functionality would go here
        console.log('ChatBridge Widget loaded for assistant ${assistantId}');
    </script>
</body>
</html>`;
}