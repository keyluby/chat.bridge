import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Headphones, Bot, MessageSquare, Clock, TrendingUp, Settings, LogOut, BarChart3, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Client, Conversation, Message, Assistant } from "@shared/schema";

interface ConversationWithMessages extends Conversation {
  messages: Message[];
  clientName?: string;
}

export default function ClientDashboard() {
  const params = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [selectedConversation, setSelectedConversation] = useState<number | null>(null);
  const [clientAuth, setClientAuth] = useState<any>(null);
  
  const clientId = params.id ? parseInt(params.id as string) : null;

  // Check authentication on component mount
  useEffect(() => {
    const authData = sessionStorage.getItem('clientAuth');
    if (!authData || !clientId) {
      setLocation('/client-login');
      return;
    }
    
    const parsedAuth = JSON.parse(authData);
    if (parsedAuth.clientId !== clientId) {
      setLocation('/client-login');
      return;
    }
    
    setClientAuth(parsedAuth);
  }, [clientId, setLocation]);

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
    },
    enabled: !!clientId && !!clientAuth
  });

  // Fetch client assistants
  const { data: assistants = [] } = useQuery({
    queryKey: ['/api/clients', clientId, 'assistants'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/assistants`);
      if (!response.ok) throw new Error('Failed to fetch assistants');
      return response.json();
    },
    enabled: !!clientId && !!clientAuth
  });

  // Fetch client conversations
  const { data: conversations = [] } = useQuery({
    queryKey: ['/api/clients', clientId, 'conversations'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/conversations`);
      if (!response.ok) throw new Error('Failed to fetch conversations');
      return response.json();
    },
    enabled: !!clientId && !!clientAuth
  });

  // Fetch client stats
  const { data: stats } = useQuery({
    queryKey: ['/api/clients', clientId, 'stats'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/stats`);
      if (!response.ok) throw new Error('Failed to fetch stats');
      return response.json();
    },
    enabled: !!clientId && !!clientAuth
  });

  const handleLogout = () => {
    sessionStorage.removeItem('clientAuth');
    setLocation('/client-login');
    toast({
      title: "Sesión cerrada",
      description: "Has cerrado sesión exitosamente"
    });
  };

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

  // Calculate stats based on real data
  const clientStats = {
    totalConversations: conversations.length,
    aiResolved: conversations.filter((c: any) => !c.isHumanTaken).length,
    humanAssisted: conversations.filter((c: any) => c.isHumanTaken).length,
    avgResponseTime: "1.2s",
    totalAssistants: assistants.length,
    activeAssistants: assistants.filter((a: any) => a.isActive).length
  };

  // Show loading or redirect if not authenticated
  if (!clientAuth) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Verificando autenticación...</p>
        </div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando dashboard...</p>
        </div>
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
              <div className="flex items-center">
                {client.logo ? (
                  <img 
                    src={client.logo} 
                    alt={client.name}
                    className="h-8 w-8 rounded-full object-cover mr-3"
                  />
                ) : (
                  <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center mr-3">
                    <span className="text-sm font-medium text-blue-600">
                      {client.name.split(' ').map((word: string) => word[0]).join('').toUpperCase().slice(0, 2)}
                    </span>
                  </div>
                )}
                <div>
                  <h1 className="text-lg font-semibold text-gray-900">{client.name}</h1>
                  <p className="text-sm text-gray-500">Dashboard del Cliente</p>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <Button 
                variant="outline"
                size="sm"
                onClick={() => selectedConversation && handleTakeControl(selectedConversation)}
                disabled={!selectedConversation}
              >
                <Headphones className="mr-2 h-4 w-4" />
                Tomar Control
              </Button>
              <Button 
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="text-gray-500 hover:text-gray-700"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Cerrar Sesión
              </Button>
            </div>
          </div>
        </div>
      </div>
      
      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <MessageSquare className="h-6 w-6 text-blue-600" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Conversaciones Totales</p>
                  <p className="text-2xl font-bold text-gray-900">{clientStats.totalConversations}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="p-2 bg-green-100 rounded-lg">
                  <Bot className="h-6 w-6 text-green-600" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">IA Resuelta</p>
                  <p className="text-2xl font-bold text-gray-900">{clientStats.aiResolved}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="p-2 bg-orange-100 rounded-lg">
                  <Users className="h-6 w-6 text-orange-600" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Asistencia Humana</p>
                  <p className="text-2xl font-bold text-gray-900">{clientStats.humanAssisted}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Clock className="h-6 w-6 text-purple-600" />
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Tiempo Promedio</p>
                  <p className="text-2xl font-bold text-gray-900">{clientStats.avgResponseTime}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Conversation history */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5" />
                  Conversaciones Recientes
                </CardTitle>
              </CardHeader>
              <CardContent>
                {conversations.length > 0 ? (
                  <div className="divide-y divide-gray-200">
                    {conversations.map((conversation: any) => (
                      <div 
                        key={conversation.id} 
                        className={`p-4 hover:bg-gray-50 cursor-pointer transition-colors ${
                          selectedConversation === conversation.id ? 'bg-blue-50' : ''
                        }`}
                        onClick={() => setSelectedConversation(conversation.id)}
                      >
                        <div className="flex items-start space-x-3">
                          <div className="flex-shrink-0">
                            <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                              <span className="text-white text-sm">👤</span>
                            </div>
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <p className="text-sm font-medium text-gray-900">
                                {conversation.userId || "Usuario Anónimo"}
                              </p>
                              <span className="text-xs text-gray-500">
                                {new Date(conversation.startedAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-gray-600">
                              Asistente: {conversation.assistantName}
                            </p>
                            <p className="mt-1 text-xs text-gray-500">
                              Sesión: {conversation.sessionId}
                            </p>
                            <div className="mt-2 flex items-center space-x-2">
                              <Badge className={getStatusColor(conversation)}>
                                {getStatusText(conversation)}
                              </Badge>
                              <span className="text-xs text-gray-500">
                                Estado: {conversation.status}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 text-gray-500">
                    <MessageSquare className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-lg font-medium">No hay conversaciones aún</p>
                    <p className="text-sm">Las conversaciones aparecerán aquí cuando los usuarios interactúen con tus asistentes</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          
          {/* Assistants and Status */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bot className="h-5 w-5" />
                  Mis Asistentes
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Total de Asistentes</span>
                    <span className="text-lg font-semibold text-gray-900">{clientStats.totalAssistants}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Asistentes Activos</span>
                    <span className="text-lg font-semibold text-green-600">{clientStats.activeAssistants}</span>
                  </div>
                  <div className="mt-4 space-y-2">
                    {assistants.length > 0 ? (
                      assistants.map((assistant: any) => (
                        <div key={assistant.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                          <div className="flex items-center">
                            {assistant.logo ? (
                              <img src={assistant.logo} alt={assistant.name} className="w-6 h-6 rounded-full mr-2" />
                            ) : (
                              <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center mr-2">
                                <Bot className="h-3 w-3 text-blue-600" />
                              </div>
                            )}
                            <span className="text-sm font-medium text-gray-900">{assistant.name}</span>
                          </div>
                          <Badge className={assistant.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                            {assistant.isActive ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-4 text-gray-500 text-sm">
                        No hay asistentes configurados
                      </div>
                    )}
                    
                    {assistants.length > 0 && (
                      <div className="pt-4 border-t border-gray-200">
                        <Link href={`/client/${clientId}/widgets`}>
                          <Button size="sm" variant="outline" className="w-full">
                            <Settings className="mr-2 h-4 w-4" />
                            Gestionar Widgets
                          </Button>
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Estado del Sistema
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Estado del Cliente</span>
                    <Badge className={client.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                      {client.status === 'active' ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Dominio</span>
                    <span className="text-sm text-gray-900">{client.domain}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Última Actualización</span>
                    <span className="text-sm text-gray-900">Hace 2 min</span>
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
