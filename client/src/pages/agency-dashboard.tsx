import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import Navbar from "@/components/layout/navbar";
import StatsCards from "@/components/stats-cards";
import ClientTable from "@/components/client-table";
import ConversationFeed from "@/components/conversation-feed";
import { useWebSocket } from "@/hooks/use-websocket";
import { Link } from "wouter";
import type { Client, Assistant, Conversation, Message } from "@shared/schema";

// Mock agency ID - in real app this would come from auth
const AGENCY_ID = 1;

interface ClientWithAssistant extends Client {
  assistants: Assistant[];
  conversationCount: number;
}

export default function AgencyDashboard() {
  const { toast } = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);

  // WebSocket for real-time updates
  useWebSocket({
    onMessage: (message) => {
      if (message.type === 'new_message' || message.type === 'human_takeover') {
        // Refresh conversations data
        queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'conversations'] });
      }
    },
    agencyId: AGENCY_ID
  });

  // Fetch agency stats
  const { data: stats } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'stats'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/stats`);
      if (!response.ok) throw new Error('Failed to fetch stats');
      return response.json();
    }
  });

  // Fetch clients with assistants
  const { data: clients = [], isLoading: clientsLoading } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'clients'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients`);
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    }
  });

  // Fetch recent conversations
  const { data: recentConversations = [] } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'conversations'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/conversations`);
      if (!response.ok) throw new Error('Failed to fetch conversations');
      return response.json();
    }
  });

  

  const mockStats = {
    activeClients: clients.filter(c => c.status === 'active').length || 0,
    assistants: clients.reduce((acc, c) => acc + c.assistants.length, 0) || 0,
    conversationsToday: stats?.conversationsToday || 0,
    humanInterventions: stats?.humanInterventions || 0
  };

  if (clientsLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Dashboard Header */}
        <div className="mb-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Agency Dashboard</h1>
              <p className="mt-2 text-gray-600">Manage your AI assistants and client widgets</p>
            </div>
            <div className="flex space-x-3">
              <Link href="/add-client">
                <Button variant="outline" className="flex items-center">
                  <Plus className="mr-2 h-4 w-4" />
                  Agregar Cliente
                </Button>
              </Link>

              <Link href="/add-assistant">
                <Button className="bg-chatbridge-primary text-white hover:bg-blue-700 flex items-center">
                  <Bot className="mr-2 h-4 w-4" />
                  Conectar Asistente N8N
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <StatsCards stats={mockStats} />

        {/* Main Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Client Management Panel */}
          <ClientTable 
            clients={clients}
            onEditClient={(client) => {
              // TODO: Implement edit client functionality
              console.log("Edit client:", client);
            }}
            onConfigureAssistant={(assistant) => {
              // TODO: Implement configure assistant functionality
              console.log("Configure assistant:", assistant);
            }}
          />

          {/* Real-time Activity Feed */}
          <ConversationFeed conversations={recentConversations} />
        </div>
      </div>
    </div>
  );
}
