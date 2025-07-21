import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { useLocation } from "wouter";
import { Search, Filter, Calendar, MessageSquare, User, ChevronRight, Clock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import ClientSidebar from "@/components/ClientSidebar";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";

interface ConversationWithMessages {
  id: number;
  sessionId: string;
  status: string;
  startedAt: string;
  messages: any[];
  assistantName: string;
}

export default function ClientConversations() {
  const [clientSession] = useSessionStorage("clientSession", null);
  const [, setLocation] = useLocation();
  const [selectedConversation, setSelectedConversation] = useState<ConversationWithMessages | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPeriod, setFilterPeriod] = useState("30");

  // Redirect if not logged in
  useEffect(() => {
    if (!clientSession) {
      setLocation("/client-login");
    }
  }, [clientSession, setLocation]);

  const clientId = clientSession?.clientId;

  // Fetch client data
  const { data: client, isLoading: clientLoading } = useQuery({
    queryKey: ['/api/clients', clientId],
    enabled: !!clientId
  });

  // Fetch agency data for branding
  const { data: agency, isLoading: agencyLoading } = useQuery({
    queryKey: ['/api/agencies', client?.agencyId],
    enabled: !!client?.agencyId
  });

  // Fetch conversations with messages
  const { data: conversationsData, isLoading: conversationsLoading } = useQuery({
    queryKey: ['/api/clients', clientId, 'conversations'],
    enabled: !!clientId,
    refetchInterval: 5000 // Real-time updates
  });

  // Fetch detailed conversation data with messages
  const conversations = conversationsData || [];

  if (!clientSession) {
    return null; // Will redirect
  }

  if (clientLoading || agencyLoading || conversationsLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando conversaciones...</p>
        </div>
      </div>
    );
  }

  const primaryColor = agency?.primaryColor || "#2563eb";
  const backgroundColor = agency?.backgroundColor || "#f8fafc";
  const textColor = agency?.textColor || "#1e293b";

  const handleTakeOver = async (conversationId: number) => {
    try {
      const response = await fetch(`/api/conversations/${conversationId}/takeover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentName: client?.name })
      });
      
      if (response.ok) {
        // Refresh conversations data
        queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
        toast({
          title: "Control tomado",
          description: "Ahora tienes control de esta conversación"
        });
      }
    } catch (error) {
      console.error("Error taking over conversation:", error);
      toast({
        title: "Error",
        description: "No se pudo tomar control de la conversación",
        variant: "destructive"
      });
    }
  };

  const filteredConversations = conversations?.filter((conv: any) => {
    const matchesSearch = !searchQuery || 
      conv.assistantName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      conv.sessionId?.toLowerCase().includes(searchQuery.toLowerCase());
    
    // Filter by period if needed
    return matchesSearch;
  }) || [];

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (date.toDateString() === today.toDateString()) {
      return `Hoy ${date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
    } else if (date.toDateString() === yesterday.toDateString()) {
      return `Ayer ${date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
    } else {
      return date.toLocaleDateString('es-ES', { 
        day: 'numeric', 
        month: 'short', 
        hour: '2-digit', 
        minute: '2-digit' 
      });
    }
  };

  const getLastMessage = (messages: any[]) => {
    if (!messages || messages.length === 0) return "Sin mensajes";
    const lastMsg = messages[messages.length - 1];
    return lastMsg.content.substring(0, 60) + (lastMsg.content.length > 60 ? "..." : "");
  };

  return (
    <div className="flex h-screen" style={{ backgroundColor }}>
      <ClientSidebar agency={agency} client={client} />
      
      <div className="flex-1 flex overflow-hidden">
        
        {/* Conversations List */}
        <div className="w-1/3 bg-white border-r border-gray-200 flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold" style={{ color: textColor }}>
                Conversaciones ({filteredConversations.length})
              </h2>
            </div>
            
            {/* Search */}
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="Buscar"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            
            {/* Filters */}
            <div className="flex gap-2">
              <select 
                value={filterPeriod}
                onChange={(e) => setFilterPeriod(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded text-sm"
              >
                <option value="7">Últimos 7 días</option>
                <option value="30">Últimos 30 días</option>
                <option value="90">Últimos 90 días</option>
              </select>
              <Button variant="outline" size="sm">
                <Filter className="h-4 w-4 mr-1" />
                Filtrar
              </Button>
            </div>
          </div>
          
          {/* Conversation List */}
          <div className="flex-1 overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-500">
                <MessageSquare className="h-12 w-12 mb-4 text-gray-300" />
                <p className="text-sm">No hay conversaciones</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {filteredConversations.map((conversation: ConversationWithMessages) => (
                  <div
                    key={conversation.id}
                    className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                      selectedConversation?.id === conversation.id ? 'bg-blue-50 border-r-2' : ''
                    }`}
                    style={selectedConversation?.id === conversation.id ? { borderRightColor: primaryColor } : {}}
                    onClick={async () => {
                      try {
                        const response = await fetch(`/api/conversations/${conversation.id}`);
                        if (response.ok) {
                          const fullConversation = await response.json();
                          setSelectedConversation(fullConversation);
                        }
                      } catch (error) {
                        console.error('Error fetching conversation details:', error);
                        setSelectedConversation(conversation);
                      }
                    }}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-gray-400" />
                        <span className="font-medium text-sm">New User</span>
                        <span 
                          className={`px-2 py-0.5 text-xs rounded-full ${
                            conversation.status === 'active' 
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {conversation.status === 'active' ? 'Activo' : 'Finalizado'}
                        </span>
                      </div>
                      <ChevronRight className="h-4 w-4 text-gray-400" />
                    </div>
                    
                    <div className="flex items-center text-xs text-blue-600 mb-2">
                      <MessageSquare className="h-3 w-3 mr-1" />
                      <span>Webchat</span>
                    </div>
                    
                    <p className="text-sm text-gray-600 mb-2">
                      {conversation.messages && conversation.messages.length > 0 
                        ? conversation.messages[conversation.messages.length - 1]?.content || 'Sin mensajes'
                        : 'Sin mensajes'
                      }
                    </p>
                    
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>{conversation.assistantName}</span>
                      <span>{formatDate(conversation.startedAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        
        {/* Conversation Detail */}
        <div className="flex-1 flex flex-col bg-gray-50">
          {selectedConversation ? (
            <>
              {/* Conversation Header */}
              <div className="bg-white p-4 border-b border-gray-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center">
                      <User className="h-5 w-5 text-gray-500" />
                    </div>
                    <div>
                      <h3 className="font-medium" style={{ color: textColor }}>
                        New User
                      </h3>
                      <p className="text-sm text-gray-600">
                        {selectedConversation.assistantName} • {formatDate(selectedConversation.startedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span 
                      className={`px-3 py-1 text-xs rounded-full font-medium ${
                        selectedConversation.status === 'active' 
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {selectedConversation.status === 'active' ? 'Conversación Activa' : 'Conversación Finalizada'}
                    </span>
                  </div>
                </div>
              </div>
              
              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {selectedConversation.messages && selectedConversation.messages.length > 0 ? (
                  selectedConversation.messages.map((message: any, index: number) => (
                    <div
                      key={message.id || index}
                      className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                          message.sender === 'user'
                            ? 'text-white'
                            : 'bg-white text-gray-800 border'
                        }`}
                        style={message.sender === 'user' ? { backgroundColor: primaryColor } : {}}
                      >
                        <p className="text-sm">{message.content}</p>
                        <p className="text-xs mt-1 opacity-70">
                          {new Date(message.timestamp).toLocaleTimeString('es-ES', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center text-gray-500 py-8">
                    <MessageSquare className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                    <p>No hay mensajes en esta conversación</p>
                  </div>
                )}
              </div>
              
              {/* Chat Input - Disabled for client view */}
              <div className="bg-white border-t border-gray-200 p-4">
                <div className="flex items-center justify-center text-gray-500 text-sm">
                  <Clock className="h-4 w-4 mr-2" />
                  Vista de solo lectura - No se pueden enviar mensajes
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center text-gray-500">
                <MessageSquare className="h-16 w-16 mx-auto mb-4 text-gray-300" />
                <h3 className="text-lg font-medium mb-2">Selecciona una conversación</h3>
                <p className="text-sm">
                  Escoge una conversación de la lista para ver los detalles y mensajes
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}