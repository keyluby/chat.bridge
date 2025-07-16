import { useState } from "react";
import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { Client, Conversation, Message } from "@shared/schema";

interface ConversationWithMessages extends Conversation {
  messages: Message[];
  clientName?: string;
}

export default function ClientDashboard() {
  const { clientId } = useParams();
  const { toast } = useToast();
  const [selectedConversation, setSelectedConversation] = useState<number | null>(null);

  // WebSocket for real-time conversation updates
  useWebSocket({
    onMessage: (message) => {
      if (message.type === 'new_message') {
        // Refresh conversation data
        queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
      }
    },
    conversationId: selectedConversation || undefined,
    agencyId: 1 // Mock agency ID
  });

  // Fetch client data
  const { data: client } = useQuery({
    queryKey: ['/api/clients', clientId],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}`);
      if (!response.ok) throw new Error('Failed to fetch client');
      return response.json();
    }
  });

  // Fetch client conversations
  const { data: conversations = [] } = useQuery({
    queryKey: ['/api/clients', clientId, 'conversations'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/conversations`);
      if (!response.ok) throw new Error('Failed to fetch conversations');
      return response.json();
    }
  });

  // Fetch client stats
  const { data: stats } = useQuery({
    queryKey: ['/api/clients', clientId, 'stats'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/stats`);
      if (!response.ok) throw new Error('Failed to fetch stats');
      return response.json();
    }
  });

  const handleTakeControl = async (conversationId: number) => {
    try {
      await apiRequest("POST", `/api/conversations/${conversationId}/take-control`, {
        agentId: 1 // Mock agent ID
      });
      toast({ title: "Control taken successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
    } catch (error) {
      toast({ 
        title: "Failed to take control", 
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive" 
      });
    }
  };

  const getStatusColor = (conversation: Conversation) => {
    if (conversation.isHumanTaken) {
      return "bg-blue-100 text-blue-800";
    }
    return "bg-green-100 text-green-800";
  };

  const getStatusText = (conversation: Conversation) => {
    return conversation.isHumanTaken ? "Human Assisted" : "AI Resolved";
  };

  const mockStats = {
    totalConversations: conversations.length,
    aiResolved: conversations.filter(c => !c.isHumanTaken).length,
    humanAssisted: conversations.filter(c => c.isHumanTaken).length,
    avgResponseTime: "1.2s"
  };

  if (!client) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Link href="/">
                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-600 mr-4">
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>
              <div className="flex items-center">
                <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center mr-3">
                  <span className="text-sm font-medium text-blue-600">
                    {client.name.split(' ').map(word => word[0]).join('').toUpperCase().slice(0, 2)}
                  </span>
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-gray-900">{client.name}</h1>
                  <p className="text-sm text-gray-500">Client Dashboard</p>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <Button 
                className="bg-chatbridge-primary text-white hover:bg-blue-700"
                onClick={() => selectedConversation && handleTakeControl(selectedConversation)}
                disabled={!selectedConversation}
              >
                <Headphones className="mr-2 h-4 w-4" />
                Take Control
              </Button>
            </div>
          </div>
        </div>
      </div>
      
      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Conversation history */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Recent Conversations</CardTitle>
              </CardHeader>
              <CardContent>
                {conversations.length > 0 ? (
                  <div className="divide-y divide-gray-200">
                    {conversations.map((conversation: Conversation) => (
                      <div 
                        key={conversation.id} 
                        className={`p-6 hover:bg-gray-50 cursor-pointer ${
                          selectedConversation === conversation.id ? 'bg-blue-50' : ''
                        }`}
                        onClick={() => setSelectedConversation(conversation.id)}
                      >
                        <div className="flex items-start space-x-3">
                          <div className="flex-shrink-0">
                            <div className="w-8 h-8 bg-chatbridge-primary rounded-full flex items-center justify-center">
                              <span className="text-white text-sm">👤</span>
                            </div>
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <p className="text-sm font-medium text-gray-900">
                                {conversation.userId || "Anonymous User"}
                              </p>
                              <span className="text-xs text-gray-500">
                                {new Date(conversation.startedAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-gray-600">
                              Session: {conversation.sessionId}
                            </p>
                            <div className="mt-2 flex items-center space-x-2">
                              <Badge className={getStatusColor(conversation)}>
                                {getStatusText(conversation)}
                              </Badge>
                              <span className="text-xs text-gray-500">
                                Status: {conversation.status}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    No conversations yet
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          
          {/* Client analytics */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Today's Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Total Conversations</span>
                    <span className="text-sm font-semibold text-gray-900">{mockStats.totalConversations}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">AI Resolved</span>
                    <span className="text-sm font-semibold text-gray-900">{mockStats.aiResolved}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Human Assisted</span>
                    <span className="text-sm font-semibold text-gray-900">{mockStats.humanAssisted}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Avg Response Time</span>
                    <span className="text-sm font-semibold text-gray-900">{mockStats.avgResponseTime}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle>Widget Status</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Status</span>
                    <Badge className={client.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                      {client.status.charAt(0).toUpperCase() + client.status.slice(1)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">N8N Connection</span>
                    <Badge className="bg-green-100 text-green-800">
                      Connected
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Last Updated</span>
                    <span className="text-sm text-gray-900">2 min ago</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
