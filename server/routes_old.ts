import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { n8nService, N8NService } from "./n8nService";
import { db } from "./db";
import { 
  agencies, clients, assistants, widgets, conversations, messages, evolutionWhatsappInstances, socialMediaIntegrations,
  type Agency, type Client, type Assistant, type Widget, type Conversation, type Message,
  type EvolutionWhatsappInstance, type SocialMediaIntegration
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

      // Configure Facebook webhook
      const frontendUrl = process.env.FRONTEND_URL || 'https://your-domain.com';
      const webhookUrl = frontendUrl + '/api/webhook/facebook-messenger/' + assistantId;

      try {
        // Subscribe to Facebook webhook events
        const subscribeUrl = 'https://graph.facebook.com/v18.0/' + pageId + '/subscribed_apps';
        const subscribeResponse = await fetch(subscribeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscribed_fields: 'messages,messaging_postbacks',
            access_token: accessToken
          })
        });

        const subscribeData = await subscribeResponse.json();
        if (subscribeData.error) {
          throw new Error('Facebook API Error: ' + subscribeData.error.message);
        }

        console.log('✅ Facebook Messenger webhook subscribed for page:', pageId);
      } catch (error) {
        console.error('⚠️ Facebook webhook subscription failed:', error);
        // Continue anyway as webhook might already be configured
      }

      const integration = await storage.createSocialMediaIntegration({
        assistantId,
        platform: 'facebook_messenger',
        platformAccountId,
        accessToken,
        configuration: {
          ...configuration,
          pageId,
          pageName,
          webhookUrl
        },
        isActive: true,
        status: 'active'
      });

      res.json({ ...integration, pageId, pageName });
    } catch (error) {
      console.error('Error creating Facebook Messenger integration:', error);
      res.status(500).json({ message: "Error creating integration" });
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

  // WhatsApp webhook endpoint for Evolution API
  app.post("/api/webhook/whatsapp/:assistantId", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      
      // Quick validation - return 200 immediately for invalid requests to stop spam
      if (!req.body || typeof req.body !== 'object') {
        return res.status(200).json({ success: true, message: 'Invalid webhook data' });
      }
      
      console.log('📱 WhatsApp webhook received - Full body:', JSON.stringify(req.body, null, 2));

      // Handle different webhook event types from Evolution API
      const { event, data } = req.body;
      
      // Handle QR Code updates
      if (event === 'qrcode.updated') {
        console.log('📱 QR Code updated for assistant:', assistantId);
        const { qrcode } = data;
        
        if (qrcode && qrcode.base64) {
          try {
            // Update QR code in database
            const instance = await storage.getEvolutionWhatsappInstance(assistantId);
            if (instance) {
              await storage.updateEvolutionWhatsappInstance(instance.id, {
                qrCode: qrcode.base64,
                connectionStatus: 'connecting',
                lastConnectionAt: new Date()
              });
              console.log('✅ QR Code updated in database');
            }
          } catch (error) {
            console.error('❌ Error updating QR code:', error);
          }
        }
        return res.json({ success: true, message: 'QR code updated' });
      }
      
      // Handle connection status updates
      if (event === 'connection.update') {
        console.log(`ℹ️ Connection update for assistant ${assistantId}:`, data.state);
        
        try {
          const instance = await storage.getEvolutionWhatsappInstance(assistantId);
          if (instance) {
            let newStatus = 'connecting';
            if (data.state === 'open') {
              newStatus = 'connected';
            } else if (data.state === 'close') {
              newStatus = 'disconnected';
            }
            
            await storage.updateEvolutionWhatsappInstance(instance.id, {
              connectionStatus: newStatus,
              lastConnectionAt: new Date()
            });
            console.log(`✅ Connection status updated to: ${newStatus}`);
          }
        } catch (error) {
          console.error('❌ Error updating connection status:', error);
        }
        
        return res.json({ success: true, message: 'Connection status updated' });
      }
      
      // Only process message events
      if (event !== 'messages.upsert') {
        console.log(`ℹ️ Ignoring webhook event: ${event}`);
        return res.json({ success: true, message: 'Event ignored' });
      }

      // Extract data from Evolution API webhook format
      const messageData = data;
      const { key, message, messageTimestamp, pushName } = messageData;
      const from = key?.remoteJid?.replace('@s.whatsapp.net', '') || key?.participant?.replace('@s.whatsapp.net', '');
      
      if (!from) {
        console.log('❌ No sender information in webhook, ignoring...');
        return res.status(200).json({ success: true, message: 'No sender info' });
      }

      console.log('📱 Processing WhatsApp message:', {
        assistantId,
        from,
        pushName,
        messageId: key?.id,
        hasMessage: !!message
      });

      // Extract message content based on message type
      let messageContent = '';
      let sessionId = from; // Use phone number as session ID

      if (message?.conversation) {
        messageContent = message.conversation;
      } else if (message?.extendedTextMessage?.text) {
        messageContent = message.extendedTextMessage.text;
      } else if (message?.imageMessage?.caption) {
        messageContent = `[Imagen] ${message.imageMessage.caption || 'Imagen enviada'}`;
      } else if (message?.audioMessage) {
        messageContent = '[Audio] Mensaje de voz enviado';
      } else if (message?.documentMessage) {
        messageContent = `[Documento] ${message.documentMessage.fileName || 'Documento enviado'}`;
      } else if (message?.stickerMessage) {
        messageContent = '[Sticker] Sticker enviado';
      } else {
        messageContent = '[Mensaje multimedia]';
      }

      if (!messageContent || messageContent === '[Mensaje multimedia]') {
        console.log('❌ No valid message content found, ignoring...');
        return res.status(200).json({ success: true, message: 'No content' });
      }

      // Find or create conversation
      let conversation = await storage.getConversationBySessionId(assistantId, sessionId);
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          sessionId,
          userId: from,
          status: 'active'
        });
      }

      // Create user message
      const newMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: messageContent,
        sender: 'user',
        messageType: 'text',
        metadata: { 
          whatsapp: true,
          from,
          pushName,
          messageId: key?.id,
          timestamp: messageTimestamp || Date.now()
        }
      });

      // Broadcast to dashboard
      broadcastToConversation(conversation.id, {
        type: 'new_message',
        conversationId: conversation.id,
        sessionId: conversation.sessionId,
        message: {
          id: newMessage.id,
          content: messageContent,
          sender: 'user',
          timestamp: newMessage.timestamp
        }
      });

      // Check if conversation is under human control
      if (conversation.isHumanTaken) {
        console.log('👤 WhatsApp conversation under human control');
        return res.json({ success: true, humanControlled: true });
      }

      // Get assistant and send to N8N if configured
      const assistant = await storage.getAssistant(assistantId);
      if (assistant && assistant.n8nWebhookUrl) {
        try {
          const response = await fetch(assistant.n8nWebhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(assistant.n8nWebhookSecret ? { 'Authorization': `Bearer ${assistant.n8nWebhookSecret}` } : {})
            },
            body: JSON.stringify({
              message: messageContent,
              sessionId,
              from,
              platform: 'whatsapp',
              timestamp: messageTimestamp || new Date().toISOString()
            })
          });

          if (response.ok) {
            const aiResponse = await response.text();
            
            // Create AI message
            const aiMessage = await storage.createMessage({
              conversationId: conversation.id,
              content: aiResponse,
              sender: 'ai',
              messageType: 'text',
              metadata: { whatsapp: true }
            });

            // Broadcast AI response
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

            // Send response back to WhatsApp via Evolution API
            const whatsappInstance = await storage.getEvolutionWhatsappInstance(assistantId);
            if (whatsappInstance) {
              await fetch(`${whatsappInstance.evolutionApiUrl}/message/sendText/${whatsappInstance.instanceName}`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'apikey': whatsappInstance.apiKey || ''
                },
                body: JSON.stringify({
                  number: from,
                  text: aiResponse
                })
              });
            }
          }
        } catch (error) {
          console.error('Error processing WhatsApp message:', error);
        }
      }

      res.json({ success: true });
    } catch (error) {
      console.error('WhatsApp webhook error:', error);
      res.status(200).json({ success: true, message: 'Webhook processed with errors' });
    }
  });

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

  // Create/Update Evolution WhatsApp Instance
  app.post("/api/assistants/:assistantId/whatsapp", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      
      if (!assistantId || isNaN(assistantId)) {
        return res.status(400).json({ message: "Invalid assistant ID" });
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

      if (!instanceName || !evolutionApiUrl) {
        return res.status(400).json({ 
          message: "Missing required fields: instanceName and evolutionApiUrl are required" 
        });
      }

      // Use server environment API key for Evolution API
      const actualApiKey = process.env.EVOLUTION_API_KEY;

      console.log('🔍 Environment check:', {
        hasApiKey: !!actualApiKey,
        nodeEnv: process.env.NODE_ENV,
        allEnvKeys: Object.keys(process.env).filter(key => key.includes('EVOLUTION'))
      });

      if (!actualApiKey) {
        console.log('❌ EVOLUTION_API_KEY not found in environment variables');
        console.log('Available environment variables:', Object.keys(process.env).sort());
        return res.status(500).json({ 
          message: "EVOLUTION_API_KEY no está configurada en las variables de entorno del servidor" 
        });
      }

      console.log('🔑 Using Evolution API key:', actualApiKey.substring(0, 8) + '...');
      console.log(`Creating/updating WhatsApp instance for assistant ${assistantId}:`, {
        instanceName,
        evolutionApiUrl: evolutionApiUrl.substring(0, 50) + '...',
        displayName,
        connectionStatus
      });

      // Call Evolution API to create the instance and get QR code
      let actualQrCode = qrCode;
      let actualConnectionStatus = connectionStatus || "connecting";
      
      try {
        // First, verify the API key with Evolution API
        console.log('🔑 Verifying Evolution API connection and credentials...');
        const testResponse = await fetch(`${evolutionApiUrl}/instance/fetchInstances`, {
          method: 'GET',
          headers: {
            'apikey': actualApiKey
          }
        });

        if (testResponse.ok) {
          const instances = await testResponse.json();
          console.log('✅ Evolution API credentials verified, found instances:', instances.length);
        } else {
          console.log('❌ Evolution API credentials failed:', testResponse.status, await testResponse.text());
          return res.status(500).json({
            message: "Error de autenticación con Evolution API. Verifica la clave de API."
          });
        }



        // Create instance with proper Evolution API configuration
        console.log('📞 Creating Evolution API instance:', { instanceName, evolutionApiUrl: evolutionApiUrl.substring(0, 50) + '...' });
        const createInstanceResponse = await fetch(`${evolutionApiUrl}/instance/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': actualApiKey
          },
          body: JSON.stringify({
            instanceName: instanceName,
            integration: "WHATSAPP-BAILEYS",
            qrcode: true,
            webhook: {
              url: webhookUrl,
              webhook_by_events: false,
              webhook_base64: false,
              events: [
                "QRCODE_UPDATED", 
                "MESSAGES_UPSERT",
                "CONNECTION_UPDATE"
              ]
            }
          })
        });

        if (createInstanceResponse.ok) {
          const instanceResult = await createInstanceResponse.json();
          console.log('✅ Evolution API instance created:', instanceResult.instance?.instanceName || 'Instance created');

          // Wait for instance to initialize
          await new Promise(resolve => setTimeout(resolve, 2000));

          // Now connect to get QR code
          console.log('🔗 Connecting instance to get QR code...');
          const connectResponse = await fetch(`${evolutionApiUrl}/instance/connect/${instanceName}`, {
            method: 'GET',
            headers: {
              'apikey': actualApiKey
            }
          });

          if (connectResponse.ok) {
            const connectResult = await connectResponse.json();
            console.log('📱 Evolution API connect response:', typeof connectResult);
            
            // Extract QR code from response
            if (connectResult.base64) {
              actualQrCode = connectResult.base64;
              console.log('✅ QR Code obtained from base64 field');
            } else if (connectResult.qrcode?.base64) {
              actualQrCode = connectResult.qrcode.base64;
              console.log('✅ QR Code obtained from qrcode.base64 field');
            } else if (connectResult.qr) {
              actualQrCode = connectResult.qr;
              console.log('✅ QR Code obtained from qr field');
            } else {
              console.log('⚠️ No QR code found in connect response, will retry...');
              actualConnectionStatus = "connecting";
            }
            
            if (actualQrCode) {
              actualConnectionStatus = "connecting";
            }
          } else {
            const errorText = await connectResponse.text();
            console.log('❌ Evolution API connect failed:', connectResponse.status, errorText);
            actualConnectionStatus = "error";
          }
        } else {
          const errorText = await createInstanceResponse.text();
          console.log('❌ Evolution API create instance failed:', createInstanceResponse.status, errorText);
          actualConnectionStatus = "error";
          throw new Error(`Error al crear instancia en Evolution API: ${createInstanceResponse.status}`);
        }
      } catch (evolutionError) {
        console.error('Evolution API error:', evolutionError);
        actualConnectionStatus = "error";
      }

      // Check if instance already exists in database
      const existingInstance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      let instance;
      if (existingInstance) {
        // Update existing instance
        instance = await storage.updateEvolutionWhatsappInstance(existingInstance.id, {
          instanceName,
          instanceId,
          apiKey: actualApiKey,
          evolutionApiUrl,
          phoneNumber,
          displayName,
          qrCode: actualQrCode,
          connectionStatus: actualConnectionStatus,
          webhookUrl,
          webhookToken,
          lastConnectionAt: new Date()
        });
      } else {
        // Create new instance
        instance = await storage.createEvolutionWhatsappInstance({
          assistantId,
          instanceName,
          instanceId,
          apiKey: actualApiKey,
          evolutionApiUrl,
          phoneNumber,
          displayName,
          qrCode: actualQrCode,
          connectionStatus: actualConnectionStatus,
          webhookUrl,
          webhookToken,
          lastConnectionAt: new Date()
        });
      }

      console.log('WhatsApp instance created/updated successfully:', instance?.id);

      // Don't expose sensitive API keys
      if (!instance) {
        throw new Error('Failed to create/update WhatsApp instance');
      }
      const { apiKey: _, ...publicInstance } = instance;
      res.json(publicInstance);
    } catch (error) {
      console.error("Error creating/updating WhatsApp instance:", error);
      res.status(500).json({ message: "Error creating/updating WhatsApp instance", error: error instanceof Error ? error.message : String(error) });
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

  // Refresh QR Code for Evolution WhatsApp Instance
  app.post("/api/assistants/:assistantId/whatsapp/qr", async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      const instance = await storage.getEvolutionWhatsappInstance(assistantId);
      
      if (!instance) {
        return res.status(404).json({ message: "WhatsApp instance not found" });
      }

      // Call Evolution API to get fresh QR code
      let newQRCode = null;
      let newConnectionStatus = 'connecting';
      
      try {
        console.log('🔄 Refreshing QR code for instance:', instance.instanceName);
        
        // First try to get existing QR
        const connectResponse = await fetch(`${instance.evolutionApiUrl}/instance/connect/${instance.instanceName}`, {
          method: 'GET',
          headers: {
            'apikey': instance.apiKey || ''
          }
        });

        if (connectResponse.ok) {
          const connectResult = await connectResponse.json();
          console.log('📱 Evolution API fresh QR response:', typeof connectResult, connectResult ? 'Has data' : 'No data');
          
          // Extract QR code from response
          if (connectResult.base64) {
            newQRCode = connectResult.base64;
            console.log('✅ Fresh QR Code obtained from base64 field');
          } else if (connectResult.qrcode?.base64) {
            newQRCode = connectResult.qrcode.base64;
            console.log('✅ Fresh QR Code obtained from qrcode.base64 field');
          } else if (connectResult.qr) {
            newQRCode = connectResult.qr;
            console.log('✅ Fresh QR Code obtained from qr field');
          } else {
            console.log('⚠️ No QR code in response, trying to restart instance...');
            
            // Try to logout and reconnect the instance to force QR generation
            const logoutResponse = await fetch(`${instance.evolutionApiUrl}/instance/logout/${instance.instanceName}`, {
              method: 'DELETE',
              headers: {
                'apikey': instance.apiKey || ''
              }
            });
            
            if (logoutResponse.ok) {
              console.log('🔄 Instance logged out, waiting for reconnection and QR...');
              await new Promise(resolve => setTimeout(resolve, 3000));
              
              // Try again after restart
              const retryConnectResponse = await fetch(`${instance.evolutionApiUrl}/instance/connect/${instance.instanceName}`, {
                method: 'GET',
                headers: {
                  'apikey': instance.apiKey || ''
                }
              });
              
              if (retryConnectResponse.ok) {
                const retryResult = await retryConnectResponse.json();
                if (retryResult.base64) {
                  newQRCode = retryResult.base64;
                  console.log('✅ QR Code obtained after logout/reconnect');
                } else if (retryResult.qrcode?.base64) {
                  newQRCode = retryResult.qrcode.base64;
                  console.log('✅ QR Code obtained after logout/reconnect from qrcode field');
                }
              }
            }
          }
        } else {
          const errorText = await connectResponse.text();
          console.log('❌ Evolution API connect failed:', connectResponse.status, errorText);
          
          // If instance doesn't exist (404), delete from database
          if (connectResponse.status === 404) {
            console.log('🗑️ Instance not found in Evolution API, deleting from database...');
            await storage.deleteEvolutionWhatsappInstance(instance.id);
            return res.status(404).json({ 
              message: "La instancia no existe en Evolution API. La configuración ha sido eliminada.",
              deleted: true
            });
          }
          
          newConnectionStatus = 'error';
        }
      } catch (evolutionError) {
        console.error('❌ Evolution API error getting fresh QR:', evolutionError);
        newConnectionStatus = 'error';
      }
      
      // Update instance with new QR code and status
      const updatedInstance = await storage.updateEvolutionWhatsappInstance(instance.id, {
        qrCode: newQRCode,
        connectionStatus: newConnectionStatus,
        lastConnectionAt: new Date()
      });

      // Don't expose sensitive API keys
      if (!updatedInstance) {
        throw new Error('Failed to update WhatsApp instance');
      }
      const { apiKey: _, ...publicInstance } = updatedInstance;
      res.json(publicInstance);
    } catch (error) {
      console.error("Error refreshing QR code:", error);
      res.status(500).json({ message: "Error refreshing QR code" });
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

function generateEmbedCode(assistantId: number, config: WidgetConfig): string {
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

function generateWidgetHtml(assistantId: number, config: WidgetConfig): string {
  const themeColors = {
    blue: '#1976D2',
    green: '#00C853',
    orange: '#FF5722',
    purple: '#9C27B0'
  };

  const primaryColor = (config as any).customColor || 
    (config.theme !== 'custom' ? themeColors[config.theme as keyof typeof themeColors] : undefined) || 
    themeColors.blue;

  return `
<style>
  .chatbridge-widget {
    position: fixed;
    ${config.position === 'bottom-right' ? 'bottom: 20px; right: 20px;' : 'bottom: 20px; left: 20px;'}
    z-index: 10000;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  }

  .chatbridge-button {
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: ${primaryColor};
    border: none;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    color: white;
    font-size: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.3s ease;
  }

  .chatbridge-button:hover {
    transform: scale(1.1);
  }

  .chatbridge-window {
    position: absolute;
    bottom: 70px;
    ${config.position === 'bottom-right' ? 'right: 0;' : 'left: 0;'}
    width: 350px;
    height: 500px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.1);
    border: 1px solid #e0e0e0;
    display: none;
    flex-direction: column;
    overflow: hidden;
  }

  .chatbridge-window.open {
    display: flex;
  }

  .chatbridge-header {
    background: ${primaryColor};
    color: white;
    padding: 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .chatbridge-close {
    background: none;
    border: none;
    color: white;
    font-size: 18px;
    cursor: pointer;
  }

  .chatbridge-messages {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    background: #f9f9f9;
  }

  .chatbridge-input-area {
    padding: 16px;
    border-top: 1px solid #e0e0e0;
    background: white;
    display: flex;
    gap: 8px;
  }

  .chatbridge-input {
    flex: 1;
    border: 1px solid #ddd;
    border-radius: 20px;
    padding: 8px 16px;
    outline: none;
  }

  .chatbridge-send {
    background: ${primaryColor};
    color: white;
    border: none;
    border-radius: 50%;
    width: 36px;
    height: 36px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .chatbridge-message {
    margin-bottom: 12px;
    padding: 8px 12px;
    border-radius: 12px;
    max-width: 80%;
  }

  .chatbridge-message.bot {
    background: white;
    align-self: flex-start;
  }

  .chatbridge-message.user {
    background: ${primaryColor};
    color: white;
    align-self: flex-end;
    margin-left: auto;
  }
</style>

<div class="chatbridge-widget">
  <button class="chatbridge-button" onclick="toggleChatbridge()">
    💬
  </button>

  <div class="chatbridge-window" id="chatbridge-window">
    <div class="chatbridge-header">
      <div>
        <h3 style="margin: 0; font-size: 16px;">Customer Support</h3>
        <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.9;">We're here to help</p>
      </div>
      <button class="chatbridge-close" onclick="toggleChatbridge()">×</button>
    </div>

    <div class="chatbridge-messages" id="chatbridge-messages">
      <div class="chatbridge-message bot">
        ${config.welcomeMessage}
      </div>
    </div>

    <div class="chatbridge-input-area">
      <input type="text" class="chatbridge-input" id="chatbridge-input" placeholder="Type your message..." onkeypress="handleKeyPress(event)">
      <button class="chatbridge-send" onclick="sendMessage()">➤</button>
    </div>
  </div>
</div>

<script>
(function() {
  const assistantId = ${assistantId};
  const sessionId = 'session_' + Math.random().toString(36).substr(2, 9);
  let isOpen = false;

  window.toggleChatbridge = function() {
    const window = document.getElementById('chatbridge-window');
    isOpen = !isOpen;
    window.className = isOpen ? 'chatbridge-window open' : 'chatbridge-window';
  };

  window.handleKeyPress = function(event) {
    if (event.key === 'Enter') {
      sendMessage();
    }
  };

  window.sendMessage = function() {
    const input = document.getElementById('chatbridge-input');
    const message = input.value.trim();
    if (!message) return;

    // Add user message to UI
    addMessage(message, 'user');
    input.value = '';

    // Send to webhook
    fetch('/api/webhook/conversation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assistantId: assistantId,
        sessionId: sessionId,
        message: message,
        sender: 'user'
      })
    });
  };

  function addMessage(content, sender) {
    const messages = document.getElementById('chatbridge-messages');
    const messageDiv = document.createElement('div');
    messageDiv.className = 'chatbridge-message ' + sender;
    messageDiv.textContent = content;
    messages.appendChild(messageDiv);
    messages.scrollTop = messages.scrollHeight;
  }

  // WebSocket connection for real-time updates
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = protocol + '//' + window.location.host + '/ws';
  const socket = new WebSocket(wsUrl);

  socket.onmessage = function(event) {
    const data = JSON.parse(event.data);
    if (data.type === 'new_message' && data.message.sender === 'ai') {
      addMessage(data.message.content, 'bot');
    }
  };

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

      // Configure Facebook webhook
      const frontendUrl = process.env.FRONTEND_URL || 'https://your-domain.com';
      const webhookUrl = frontendUrl + '/api/webhook/facebook-messenger/' + assistantId;
      const verifyToken = 'chatbridge-fb-verify-token';

      try {
        // Subscribe to page webhook events
        const fbApiUrl = 'https://graph.facebook.com/v18.0/' + pageId + '/subscribed_apps';
        const subscribeResponse = await fetch(fbApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscribed_fields: 'messages,messaging_postbacks,messaging_optins,message_deliveries,message_reads',
            access_token: accessToken
          })
        });

        const subscribeData = await subscribeResponse.json();
        if (subscribeData.error) {
          throw new Error('Facebook API Error: ' + subscribeData.error.message);
        }

        console.log('✅ Facebook Messenger webhook subscribed for page:', pageId);
      } catch (error) {
        console.error('⚠️ Facebook webhook subscription failed:', error);
        // Continue anyway as webhook might already be configured
      }

      const integration = await storage.createSocialMediaIntegration({
        assistantId,
        platform: 'facebook_messenger',
        platformAccountId,
        accessToken,
        pageId,
        pageName,
        configuration: {
          ...configuration,
          webhookUrl,
          verifyToken
        },
        isActive: true,
        status: 'active'
      });

      res.json({ ...integration, pageName, pageId });
    } catch (error) {
      console.error('Error creating Facebook Messenger integration:', error);
      res.status(500).json({ message: "Error creating integration" });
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

  // Webhooks section (removed duplicate integration APIs above)
  
  // Facebook Messenger Webhook
  app.post('/api/webhook/facebook-messenger/:assistantId', async (req, res) => {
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

  // Facebook Messenger Webhook
  app.post('/api/webhook/facebook-messenger/:assistantId', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      console.log('📱 Facebook Messenger webhook:', JSON.stringify(req.body, null, 2));

      const { entry } = req.body;
      if (!entry || !entry[0] || !entry[0].messaging) {
        return res.status(200).json({ success: true });
      }

      const messaging = entry[0].messaging[0];
      if (!messaging.message || messaging.message.is_echo) {
        return res.status(200).json({ success: true });
      }

      const senderId = messaging.sender.id;
      const messageText = messaging.message.text || '[Attachment]';
      
      // Get sender profile
      let userName = senderId;
      try {
        const integration = await storage.getSocialMediaIntegration('facebook_messenger', assistantId);
        if (integration) {
          const profileUrl = 'https://graph.facebook.com/v18.0/' + senderId + '?fields=first_name,last_name&access_token=' + integration.accessToken;
          const profileResponse = await fetch(profileUrl);
          const profileData = await profileResponse.json();
          if (!profileData.error) {
            userName = (profileData.first_name + ' ' + profileData.last_name).trim();
          }
        }
      } catch (error) {
        console.log('Could not get sender profile:', error);
      }

      let conversation = await storage.getConversationByUserAndAssistant(senderId, assistantId);
      
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          userIdentifier: senderId,
          userName,
          platform: 'facebook_messenger',
          status: 'active',
          lastMessageAt: new Date()
        });
      }

      const userMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: messageText,
        sender: 'user',
        messageType: 'text',
        metadata: JSON.stringify({
          facebook_message_id: messaging.message.mid,
          sender_id: senderId,
          timestamp: messaging.timestamp
        })
      });

      broadcastToConversation(conversation.id, {
        type: 'message',
        message: userMessage,
        conversation: { ...conversation, userName, platform: 'facebook_messenger' }
      });

      if (conversation.humanControlActive) {
        console.log('🤖 Conversation under human control, skipping AI');
        return res.status(200).json({ success: true });
      }

      const assistant = await storage.getAssistantById(assistantId);
      if (assistant && assistant.n8nWebhookUrl) {
        try {
          await fetch(assistant.n8nWebhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: messageText,
              from: senderId,
              userName,
              conversationId: conversation.id,
              platform: 'facebook_messenger'
            })
          });
        } catch (error) {
          console.error('❌ Error sending to assistant webhook:', error);
        }
      }

      res.status(200).json({ success: true });
    } catch (error) {
      console.error('❌ Facebook Messenger webhook error:', error);
      res.status(500).json({ error: 'Webhook processing failed' });
    }
  });

  app.get('/api/webhook/facebook-messenger/:assistantId', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const VERIFY_TOKEN = 'chatbridge-fb-verify-token';

    if (mode && token) {
      if (mode === 'subscribe' && token === VERIFY_TOKEN) {
        console.log('✅ Facebook Messenger webhook verified');
        res.status(200).send(challenge);
      } else {
        res.sendStatus(403);
      }
    } else {
      res.sendStatus(400);
    }
  });

  // Instagram Direct Webhook
  app.post('/api/webhook/instagram-direct/:assistantId', async (req, res) => {
    try {
      const assistantId = parseInt(req.params.assistantId);
      console.log('📱 Instagram Direct webhook:', JSON.stringify(req.body, null, 2));

      const { entry } = req.body;
      if (!entry || !entry[0] || !entry[0].messaging) {
        return res.status(200).json({ success: true });
      }

      const messaging = entry[0].messaging[0];
      if (!messaging.message) {
        return res.status(200).json({ success: true });
      }

      const senderId = messaging.sender.id;
      const messageText = messaging.message.text || '[Attachment]';
      
      let userName = senderId;
      try {
        const integration = await storage.getSocialMediaIntegration('instagram_direct', assistantId);
        if (integration) {
          const profileUrl = 'https://graph.facebook.com/v18.0/' + senderId + '?fields=username,name&access_token=' + integration.accessToken;
          const profileResponse = await fetch(profileUrl);
          const profileData = await profileResponse.json();
          if (!profileData.error) {
            userName = profileData.name || ('@' + profileData.username) || senderId;
          }
        }
      } catch (error) {
        console.log('Could not get sender profile:', error);
      }

      let conversation = await storage.getConversationByUserAndAssistant(senderId, assistantId);
      
      if (!conversation) {
        conversation = await storage.createConversation({
          assistantId,
          userIdentifier: senderId,
          userName,
          platform: 'instagram_direct',
          status: 'active',
          lastMessageAt: new Date()
        });
      }

      const userMessage = await storage.createMessage({
        conversationId: conversation.id,
        content: messageText,
        sender: 'user',
        messageType: 'text',
        metadata: JSON.stringify({
          instagram_message_id: messaging.message.mid,
          sender_id: senderId,
          timestamp: messaging.timestamp
        })
      });

      broadcastToConversation(conversation.id, {
        type: 'message',
        message: userMessage,
        conversation: { ...conversation, userName, platform: 'instagram_direct' }
      });

      if (conversation.humanControlActive) {
        console.log('🤖 Conversation under human control, skipping AI');
        return res.status(200).json({ success: true });
      }

      const assistant = await storage.getAssistantById(assistantId);
      if (assistant && assistant.n8nWebhookUrl) {
        try {
          await fetch(assistant.n8nWebhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: messageText,
              from: senderId,
              userName,
              conversationId: conversation.id,
              platform: 'instagram_direct'
            })
          });
        } catch (error) {
          console.error('❌ Error sending to assistant webhook:', error);
        }
      }

      res.status(200).json({ success: true });
    } catch (error) {
      console.error('❌ Instagram Direct webhook error:', error);
      res.status(500).json({ error: 'Webhook processing failed' });
    }
  });
})();
</script>
  `;
}