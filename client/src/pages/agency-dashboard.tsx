import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertClientSchema, insertAssistantSchema } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import Navbar from "@/components/layout/navbar";
import StatsCards from "@/components/stats-cards";
import ClientTable from "@/components/client-table";
import ConversationFeed from "@/components/conversation-feed";
import { useWebSocket } from "@/hooks/use-websocket";
import type { Client, Assistant, Conversation, Message } from "@shared/schema";

// Mock agency ID - in real app this would come from auth
const AGENCY_ID = 1;

interface ClientWithAssistant extends Client {
  assistants: Assistant[];
  conversationCount: number;
}

export default function AgencyDashboard() {
  const { toast } = useToast();
  const [isAddClientOpen, setIsAddClientOpen] = useState(false);
  const [isAddAssistantOpen, setIsAddAssistantOpen] = useState(false);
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

  const clientForm = useForm({
    resolver: zodResolver(insertClientSchema.extend({
      agencyId: insertClientSchema.shape.agencyId.default(AGENCY_ID)
    })),
    defaultValues: {
      agencyId: AGENCY_ID,
      name: "",
      domain: "",
      email: "",
      status: "active"
    }
  });

  const assistantForm = useForm({
    resolver: zodResolver(insertAssistantSchema),
    defaultValues: {
      clientId: 0,
      name: "",
      n8nWebhookUrl: "",
      n8nWebhookSecret: "",
      isActive: true
    }
  });

  const handleAddClient = async (data: any) => {
    try {
      await apiRequest("POST", "/api/clients", data);
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'stats'] });
      toast({ title: "Client added successfully" });
      setIsAddClientOpen(false);
      clientForm.reset();
    } catch (error) {
      toast({ 
        title: "Failed to add client", 
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive" 
      });
    }
  };

  const handleAddAssistant = async (data: any) => {
    try {
      await apiRequest("POST", "/api/assistants", data);
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'stats'] });
      toast({ title: "Assistant connected successfully" });
      setIsAddAssistantOpen(false);
      assistantForm.reset();
    } catch (error) {
      toast({ 
        title: "Failed to connect assistant", 
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive" 
      });
    }
  };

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
              <Dialog open={isAddClientOpen} onOpenChange={setIsAddClientOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="flex items-center">
                    <Plus className="mr-2 h-4 w-4" />
                    Add Client
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add New Client</DialogTitle>
                  </DialogHeader>
                  <Form {...clientForm}>
                    <form onSubmit={clientForm.handleSubmit(handleAddClient)} className="space-y-4">
                      <FormField
                        control={clientForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Client Name</FormLabel>
                            <FormControl>
                              <Input placeholder="Company Name" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={clientForm.control}
                        name="domain"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Domain</FormLabel>
                            <FormControl>
                              <Input placeholder="example.com" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={clientForm.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="contact@example.com" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={clientForm.control}
                        name="status"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Status</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="active">Active</SelectItem>
                                <SelectItem value="inactive">Inactive</SelectItem>
                                <SelectItem value="pending">Pending</SelectItem>
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="flex justify-end space-x-2">
                        <Button type="button" variant="outline" onClick={() => setIsAddClientOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit">Add Client</Button>
                      </div>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>

              <Dialog open={isAddAssistantOpen} onOpenChange={setIsAddAssistantOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-chatbridge-primary text-white hover:bg-blue-700 flex items-center">
                    <Bot className="mr-2 h-4 w-4" />
                    Connect N8N Assistant
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Connect N8N Assistant</DialogTitle>
                  </DialogHeader>
                  <Form {...assistantForm}>
                    <form onSubmit={assistantForm.handleSubmit(handleAddAssistant)} className="space-y-4">
                      <FormField
                        control={assistantForm.control}
                        name="clientId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Client</FormLabel>
                            <Select onValueChange={(value) => field.onChange(parseInt(value))}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Select a client" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {clients.map((client) => (
                                  <SelectItem key={client.id} value={client.id.toString()}>
                                    {client.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={assistantForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Assistant Name</FormLabel>
                            <FormControl>
                              <Input placeholder="Support Assistant" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={assistantForm.control}
                        name="n8nWebhookUrl"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>N8N Webhook URL</FormLabel>
                            <FormControl>
                              <Input placeholder="https://your-n8n-instance.com/webhook/..." {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={assistantForm.control}
                        name="n8nWebhookSecret"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Webhook Secret (Optional)</FormLabel>
                            <FormControl>
                              <Input type="password" placeholder="secret-key" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="flex justify-end space-x-2">
                        <Button type="button" variant="outline" onClick={() => setIsAddAssistantOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit">Connect Assistant</Button>
                      </div>
                    </form>
                  </Form>
                </DialogContent>
              </Dialog>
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
