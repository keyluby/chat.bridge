import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { useLocation } from "wouter";
import { Search, Filter, Calendar, MessageSquare, User, ChevronRight, Clock, UserCheck, BotOff, Send, RefreshCw, Bot, Trash2 } from "lucide-react";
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
  const [humanTakeoverConversations, setHumanTakeoverConversations] = useState<Set<number>>(new Set());
  const [messageInputs, setMessageInputs] = useState<Record<number, string>>({});
  const [sendingMessages, setSendingMessages] = useState<Set<number>>(new Set());
  const { toast } = useToast();

  // Get clientId first
  const clientId = clientSession?.clientId;

  // Redirect if not logged in
  useEffect(() => {
    if (!clientSession) {
      setLocation("/client-login");
    }
  }, [clientSession, setLocation]);

  // WebSocket connection for real-time updates
  useEffect(() => {
    if (!selectedConversation?.id || !clientId) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      console.log('WebSocket connected for conversation:', selectedConversation.id);
      // Join conversation room
      socket.send(JSON.stringify({
        type: 'join_conversation',
        conversationId: selectedConversation.id
      }));
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'new_message' && data.conversationId === selectedConversation.id) {
          // Refresh conversation data to show new message
          queryClient.invalidateQueries({ queryKey: ['/api/conversations', selectedConversation.id] });
          queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
        } else if (data.type === 'human_takeover_status') {
          // Update human takeover status
          queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
        } else if (data.type === 'human_takeover_started') {
          // Show notification in conversation panel
          console.log('🚨 Human takeover notification received in dashboard');
          queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
          queryClient.invalidateQueries({ queryKey: ['/api/conversations', selectedConversation.id] });
        } else if (data.type === 'human_takeover_ended') {
          // Show notification in conversation panel
          console.log('🤖 AI resumed notification received in dashboard');
          queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
          queryClient.invalidateQueries({ queryKey: ['/api/conversations', selectedConversation.id] });
        } else if (data.type === 'human_message') {
          // Human message sent - refresh immediately
          console.log('👤 Human message notification received in dashboard');
          queryClient.invalidateQueries({ queryKey: ['/api/conversations', selectedConversation.id] });
          queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    return () => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [selectedConversation?.id, clientId]);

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

  // Function to take control of conversation
  const takeControlOfConversation = async (conversationId: number) => {
    try {
      const response = await fetch(`/api/conversations/${conversationId}/takeover`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          agentId: 1, // Current agent ID
          agentName: client?.name || 'Cliente Support'
        }),
      });

      if (response.ok) {
        setHumanTakeoverConversations(prev => new Set([...prev, conversationId]));
        toast({
          title: "✅ Control tomado",
          description: "Ahora puedes responder manualmente a esta conversación",
        });
        // Refresh conversations to show updated status
        await queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
        await queryClient.invalidateQueries({ queryKey: ['/api/conversations', conversationId] });
      } else {
        throw new Error('Failed to take control');
      }
    } catch (error) {
      console.error('Error taking control:', error);
      toast({
        title: "❌ Error",
        description: "No se pudo tomar control de la conversación",
        variant: "destructive",
      });
    }
  };

  // Function to release conversation back to AI
  const releaseConversation = async (conversationId: number) => {
    try {
      const response = await fetch(`/api/conversations/${conversationId}/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        setHumanTakeoverConversations(prev => {
          const newSet = new Set(prev);
          newSet.delete(conversationId);
          return newSet;
        });
        setMessageInputs(prev => {
          const newInputs = { ...prev };
          delete newInputs[conversationId];
          return newInputs;
        });
        toast({
          title: "✅ Conversación liberada",
          description: "El asistente AI retomará esta conversación con todo el contexto",
        });
        await queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
        await queryClient.invalidateQueries({ queryKey: ['/api/conversations', conversationId] });
      } else {
        throw new Error('Failed to release conversation');
      }
    } catch (error) {
      console.error('Error releasing conversation:', error);
      toast({
        title: "❌ Error",
        description: "No se pudo liberar la conversación",
        variant: "destructive",
      });
    }
  };

  // Function to send human message
  const sendHumanMessage = async (conversationId: number) => {
    const content = messageInputs[conversationId]?.trim();
    if (!content) return;

    setSendingMessages(prev => new Set([...prev, conversationId]));

    try {
      const response = await fetch(`/api/conversations/${conversationId}/send-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content,
          sender: 'human'
        }),
      });

      if (response.ok) {
        // Clear the input
        setMessageInputs(prev => ({
          ...prev,
          [conversationId]: ''
        }));

        toast({
          title: "✅ Mensaje enviado",
          description: "Tu respuesta se ha enviado al usuario",
        });

        // Refresh conversations to show the new message
        await queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'conversations'] });
      } else {
        throw new Error('Failed to send message');
      }
    } catch (error) {
      console.error('Error sending human message:', error);
      toast({
        title: "❌ Error",
        description: "No se pudo enviar el mensaje",
        variant: "destructive",
      });
    } finally {
      setSendingMessages(prev => {
        const newSet = new Set(prev);
        newSet.delete(conversationId);
        return newSet;
      });
    }
  };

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
                            ((conversation as any).isHumanTaken || humanTakeoverConversations.has(conversation.id))
                              ? 'bg-orange-100 text-orange-800'
                              : conversation.status === 'active' 
                                ? 'bg-green-100 text-green-800'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {((conversation as any).isHumanTaken || humanTakeoverConversations.has(conversation.id)) ? '👤 Humano' : conversation.status === 'active' ? 'Activo' : 'Finalizado'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {((conversation as any).isHumanTaken || humanTakeoverConversations.has(conversation.id)) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              releaseConversation(conversation.id);
                            }}
                            className="text-xs h-6 px-2 bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100"
                          >
                            <BotOff className="h-3 w-3 mr-1" />
                            Liberar
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              takeControlOfConversation(conversation.id);
                            }}
                            className="text-xs h-6 px-2 bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100"
                          >
                            <UserCheck className="h-3 w-3 mr-1" />
                            Control
                          </Button>
                        )}
                        <ChevronRight className="h-4 w-4 text-gray-400" />
                      </div>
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
                        ((selectedConversation as any).isHumanTaken || humanTakeoverConversations.has(selectedConversation.id))
                          ? 'bg-orange-100 text-orange-800'
                          : selectedConversation.status === 'active' 
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {((selectedConversation as any).isHumanTaken || humanTakeoverConversations.has(selectedConversation.id)) ? '👤 Control Humano Activo' : selectedConversation.status === 'active' ? 'Conversación Activa' : 'Conversación Finalizada'}
                    </span>

                    {/* Human Takeover Controls in Detail View */}
                    {((selectedConversation as any).isHumanTaken || humanTakeoverConversations.has(selectedConversation.id)) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => releaseConversation(selectedConversation.id)}
                        className="bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100"
                      >
                        <BotOff className="h-4 w-4 mr-1" />
                        Liberar al AI
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => takeControlOfConversation(selectedConversation.id)}
                        className="bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100"
                      >
                        <UserCheck className="h-4 w-4 mr-1" />
                        Tomar Control
                      </Button>
                    )}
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
                            : message.sender === 'human' 
                              ? 'bg-orange-50 text-orange-900 border border-orange-200'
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

              {/* Chat Input - Active for Human Takeover */}
              <div className="bg-white border-t border-gray-200 p-4">
                {(selectedConversation as any).isHumanTaken || humanTakeoverConversations.has(selectedConversation.id) ? (
                  <div className="space-y-3">
                    <div className="flex items-center text-orange-600 text-sm font-medium">
                      <UserCheck className="h-4 w-4 mr-2" />
                      Modo Control Humano - Respuestas en tiempo real
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={messageInputs[selectedConversation.id] || ''}
                        onChange={(e) => setMessageInputs(prev => ({
                          ...prev,
                          [selectedConversation.id]: e.target.value
                        }))}
                        placeholder="Escribe tu respuesta..."
                        className="flex-1"
                        onKeyPress={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            sendHumanMessage(selectedConversation.id);
                          }
                        }}
                      />
                      <Button
                        onClick={() => sendHumanMessage(selectedConversation.id)}
                        disabled={sendingMessages.has(selectedConversation.id) || !messageInputs[selectedConversation.id]?.trim()}
                        className="px-4"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {sendingMessages.has(selectedConversation.id) ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center text-gray-500 text-sm">
                    <Bot className="h-4 w-4 mr-2" />
                    Vista de solo lectura - Toma control para responder manualmente
                  </div>
                )}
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