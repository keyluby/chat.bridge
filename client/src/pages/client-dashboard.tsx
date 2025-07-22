import { useQuery } from "@tanstack/react-query";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { BarChart3, MessageCircle, Users, TrendingUp, Clock, RefreshCw, Bot, ChevronDown, ChevronRight, User, Trash2, MessageSquare, Send, UserCheck, BotOff } from "lucide-react";
import { useState } from "react";
import ClientSidebar from "@/components/ClientSidebar";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast"

export default function ClientDashboard() {
  const [clientSession] = useSessionStorage("clientSession", null);
  const [, setLocation] = useLocation();
  const params = useParams();

  // Get client ID from URL params (for agency view) or session (for client direct login)
  const clientId = params?.id ? parseInt(params.id as string) : (clientSession as any)?.clientId;
  const isAgencyView = !!params?.id; // If accessing via /client/:id/dashboard, it's agency view

  // Only redirect to login if it's not an agency view and no client session
  useEffect(() => {
    if (!isAgencyView && !clientSession) {
      setLocation("/client-login");
    }
  }, [clientSession, setLocation, isAgencyView]);

  // Fetch client data
  const { data: client, isLoading: clientLoading } = useQuery({
    queryKey: ['/api/clients', clientId],
    enabled: !!clientId
  });

  // Fetch agency data for branding
  const { data: agency, isLoading: agencyLoading } = useQuery({
    queryKey: ['/api/agencies', (client as any)?.agencyId],
    enabled: !!(client as any)?.agencyId
  });

  // Fetch client stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['/api/clients', clientId, 'stats'],
    enabled: !!clientId
  });

  // Fetch client assistants
  const { data: assistants, isLoading: assistantsLoading } = useQuery({
    queryKey: ['/api/clients', clientId, 'assistants'],
    enabled: !!clientId
  });

  const { data: conversations = [], refetch: refetchConversations, isLoading: conversationsLoading } = useQuery({
    queryKey: ['/api/clients', clientId, 'conversations'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/conversations`);
      if (!response.ok) {
        throw new Error('Failed to fetch conversations');
      }
      return response.json();
    },
    enabled: !!clientId,
    refetchInterval: 10000 // Refetch every 10 seconds
  });

  // Auto-sync N8N conversations when component mounts
  useEffect(() => {
    if (clientId && (assistants as any)?.length > 0) {
      // Auto sync conversations when the dashboard loads
      syncN8NConversations();
    }
  }, [clientId, assistants]);

  // Show sync status
  const [isSyncing, setIsSyncing] = useState(false);
  
  // State for expanded conversations
  const [expandedConversations, setExpandedConversations] = useState<Set<string>>(new Set());
  
  // State for human takeover
  const [humanTakeoverConversations, setHumanTakeoverConversations] = useState<Set<number>>(new Set());
  const [messageInputs, setMessageInputs] = useState<Record<number, string>>({});
  const [sendingMessages, setSendingMessages] = useState<Set<number>>(new Set());

  // Toggle conversation expansion
  const toggleConversation = (conversationId: string) => {
    const newExpanded = new Set(expandedConversations);
    if (newExpanded.has(conversationId)) {
      newExpanded.delete(conversationId);
    } else {
      newExpanded.add(conversationId);
    }
    setExpandedConversations(newExpanded);
  };

  // Helper function to format message content with iframe support
  const formatMessageContent = (content: string) => {
    if (!content) return 'Sin contenido';
    
    // Detect iframe tags in the message (both self-closing and regular)
    const iframeRegex = /<iframe[^>]*(?:\/>|>.*?<\/iframe>)/gi;
    const iframes = content.match(iframeRegex);
    
    console.log('Processing message content:', content);
    console.log('Found iframes:', iframes);
    
    if (!iframes) {
      // No iframes found, return normal text with line breaks
      const lines = content.split('\n').filter(line => line.trim());
      return lines.map((line, index) => (
        <div key={index} className="mb-1 leading-relaxed">
          {line.trim()}
        </div>
      ));
    }
    
    // Split content by iframes and render them
    const parts = content.split(iframeRegex);
    const result = [];
    
    for (let i = 0; i < parts.length; i++) {
      // Add text part if it exists
      if (parts[i] && parts[i].trim()) {
        const lines = parts[i].split('\n').filter(line => line.trim());
        result.push(
          <div key={`text-${i}`} className="mb-2">
            {lines.map((line, lineIndex) => (
              <div key={lineIndex} className="mb-1 leading-relaxed">
                {line.trim()}
              </div>
            ))}
          </div>
        );
      }
      
      // Add iframe if it exists
      if (i < iframes.length) {
        const iframeHtml = iframes[i];
        
        // Extract iframe attributes for security
        const srcMatch = iframeHtml.match(/src=['"]([^'"]*)['"]/i);
        const widthMatch = iframeHtml.match(/width=['"]([^'"]*)['"]/i);
        const heightMatch = iframeHtml.match(/height=['"]([^'"]*)['"]/i);
        
        if (srcMatch) {
          const src = srcMatch[1];
          const width = widthMatch ? widthMatch[1] : '100%';
          const height = heightMatch ? heightMatch[1] : '250';
          
          // Security check: only allow trusted domains
          const allowedDomains = [
            'youtube.com', 'www.youtube.com', 'youtu.be',
            'vimeo.com', 'player.vimeo.com',
            'codepen.io', 'codesandbox.io', 'stackblitz.com',
            'replit.com', 'docs.google.com', 'forms.gle',
            'calendly.com', 'drive.google.com', 'loom.com',
            'figma.com', 'miro.com', 'canva.com'
          ];
          
          try {
            const url = new URL(src);
            const isAllowed = allowedDomains.some(domain => 
              url.hostname === domain || url.hostname.endsWith('.' + domain)
            );
            
            if (isAllowed) {
              result.push(
                <div key={`iframe-${i}`} className="my-3">
                  <iframe
                    src={src}
                    width={width}
                    height={height}
                    frameBorder="0"
                    allowFullScreen
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    className="rounded-lg border border-gray-200 w-full max-w-full"
                    style={{ maxWidth: '100%', height: height + 'px' }}
                    title={`Contenido embebido ${i + 1}`}
                  />
                </div>
              );
            } else {
              result.push(
                <div key={`iframe-warning-${i}`} className="my-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-yellow-800 text-sm">
                    🔒 Contenido embebido bloqueado por seguridad. Dominio no permitido: {url.hostname}
                  </p>
                  <details className="mt-2">
                    <summary className="text-xs text-yellow-600 cursor-pointer">Ver código iframe</summary>
                    <pre className="text-xs text-gray-600 mt-1 bg-gray-50 p-2 rounded overflow-x-auto">
                      {iframeHtml}
                    </pre>
                  </details>
                </div>
              );
            }
          } catch (error) {
            console.error('Error parsing iframe URL:', error);
            result.push(
              <div key={`iframe-error-${i}`} className="my-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-800 text-sm">
                  ❌ Error al procesar iframe: URL inválida
                </p>
                <details className="mt-2">
                  <summary className="text-xs text-red-600 cursor-pointer">Ver código iframe</summary>
                  <pre className="text-xs text-gray-600 mt-1 bg-gray-50 p-2 rounded overflow-x-auto">
                    {iframeHtml}
                  </pre>
                </details>
              </div>
            );
          }
        }
      }
    }
    
    return <div>{result}</div>;
  };

  // Function to delete a message
  const deleteMessage = async (messageId: number, conversationId: number) => {
    try {
      const response = await fetch(`/api/messages/${messageId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast({
          title: "✅ Mensaje eliminado",
          description: "El mensaje ha sido eliminado correctamente",
        });
        // Refresh conversations to reflect the deletion
        await refetchConversations();
      } else {
        throw new Error('Failed to delete message');
      }
    } catch (error) {
      console.error('Error deleting message:', error);
      toast({
        title: "❌ Error al eliminar",
        description: "No se pudo eliminar el mensaje. Inténtalo de nuevo.",
        variant: "destructive",
      });
    }
  };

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
          agentName: 'Cliente Support'
        }),
      });

      if (response.ok) {
        setHumanTakeoverConversations(prev => new Set([...prev, conversationId]));
        toast({
          title: "✅ Control tomado",
          description: "Ahora puedes responder manualmente a esta conversación",
        });
        await refetchConversations();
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
        await refetchConversations();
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
        await refetchConversations();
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

  const syncN8NConversations = async () => {
    if (isSyncing) return; // Prevent multiple syncs
    
    setIsSyncing(true);
    try {
      console.log('🔄 Starting N8N conversation sync for client:', clientId);
      
      const response = await fetch(`/api/clients/${clientId}/sync-n8n-conversations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const result = await response.json();
      console.log('✅ Sync result:', result);

      if (result.success) {
        toast({
          title: "✅ Conversaciones sincronizadas",
          description: `${result.syncedConversations} conversaciones encontradas desde N8N`,
        });
        // Force refresh conversations after sync
        await refetchConversations();
      } else {
        console.error('❌ Sync failed:', result);
        toast({
          title: "⚠️ Sincronización completada",
          description: result.error || 'Revisa que tus asistentes tengan webhooks de N8N configurados',
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('❌ Error syncing N8N conversations:', error);
      toast({
        title: "❌ Error de conexión",
        description: "No se pudo conectar con el servicio de N8N. Verifica la configuración.",
        variant: "destructive",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Only check client session if not in agency view
  if (!isAgencyView && !clientSession) {
    return null; // Will redirect
  }

  if (clientLoading || statsLoading || assistantsLoading || agencyLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando dashboard...</p>
        </div>
      </div>
    );
  }

  const primaryColor = agency?.primaryColor || "#2563eb";
  const accentColor = agency?.accentColor || "#059669";
  const backgroundColor = agency?.backgroundColor || "#f8fafc";
  const textColor = agency?.textColor || "#1e293b";

  const statsCards = [
    {
      title: "Conversaciones Totales",
      value: stats?.totalConversations || 0,
      icon: MessageCircle,
      color: primaryColor,
      bgColor: `${primaryColor}1a`
    },
    {
      title: "IA Resuelta",
      value: stats?.aiResolved || 0,
      icon: Bot,
      color: accentColor,
      bgColor: `${accentColor}1a`
    },
    {
      title: "Intervención Humana",
      value: stats?.humanIntervention || 0,
      icon: Users,
      color: "#f59e0b",
      bgColor: "#f59e0b1a"
    },
    {
      title: "Tiempo Promedio",
      value: "2.3 min",
      icon: Clock,
      color: "#8b5cf6",
      bgColor: "#8b5cf61a"
    }
  ];

  return (
    <div className="flex h-screen" style={{ backgroundColor }}>
      <ClientSidebar agency={agency} client={client} />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-white shadow-sm border-b border-gray-200">
          <div className="px-6 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold" style={{ color: textColor }}>
                  Analítica
                </h1>
                <p className="text-gray-600">
                  Panel de control y métricas de tus asistentes IA
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select 
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  defaultValue="90"
                >
                  <option value="7">Últimos 7 días</option>
                  <option value="30">Últimos 30 días</option>
                  <option value="90">Últimos 90 días</option>
                </select>
                <p className="text-xs text-gray-500">
                  Actualizado 21 jul. 11:00
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
                <p className="text-muted-foreground">
                  Gestiona las conversaciones y rendimiento de tus asistentes IA
                </p>
              </div>
              <Button 
                onClick={syncN8NConversations} 
                disabled={isSyncing}
                className="flex items-center gap-2"
              >
                <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Sincronizando...' : 'Sincronizar N8N'}
              </Button>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {statsCards.map((stat, index) => {
                const Icon = stat.icon;
                return (
                  <div 
                    key={index}
                    className="bg-white p-6 rounded-xl border border-gray-100 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600 mb-1">
                          {stat.title}
                        </p>
                        <p className="text-2xl font-bold" style={{ color: stat.color }}>
                          {stat.value}
                        </p>
                      </div>
                      <div 
                        className="p-3 rounded-lg"
                        style={{ backgroundColor: stat.bgColor }}
                      >
                        <Icon className="h-6 w-6" style={{ color: stat.color }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

              {/* Messages Chart */}
              <div className="bg-white p-6 rounded-xl border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold" style={{ color: textColor }}>
                    Mensajes entrantes
                  </h3>
                  <span className="text-sm text-gray-500">N/A</span>
                </div>
                <p className="text-sm text-gray-600 mb-6">
                  La cantidad de mensajes de texto enviados por los usuarios a tu asistente
                </p>

                {/* Mock Chart Area */}
                <div className="h-48 border-2 border-dashed border-gray-200 rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <BarChart3 className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">
                      Gráfico de mensajes entrantes
                    </p>
                    <p className="text-xs text-gray-400">
                      Datos próximamente disponibles
                    </p>
                  </div>
                </div>

                <div className="flex justify-between items-center mt-4 text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: primaryColor }}></div>
                    <span>El último</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-orange-400"></div>
                    <span>Anterior</span>
                  </div>
                </div>
              </div>

              {/* Conversations Chart */}
              <div className="bg-white p-6 rounded-xl border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold" style={{ color: textColor }}>
                    Conversaciones
                  </h3>
                  <span className="text-sm text-gray-500">N/A</span>
                </div>
                <p className="text-sm text-gray-600 mb-6">
                  La cantidad de conversaciones/usuarios que ha tenido tu asistente
                </p>

                {/* Mock Chart Area */}
                <div className="h-48 border-2 border-dashed border-gray-200 rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <TrendingUp className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">
                      Gráfico de conversaciones
                    </p>
                    <p className="text-xs text-gray-400">
                      Datos próximamente disponibles
                    </p>
                  </div>
                </div>

                <div className="flex justify-between items-center mt-4 text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: accentColor }}></div>
                    <span>El último</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-orange-400"></div>
                    <span>Anterior</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Real Conversations from N8N */}
            <div className="bg-white rounded-xl border border-gray-100 p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold" style={{ color: textColor }}>
                  Conversaciones Reales ({conversations.length})
                </h2>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500">
                    {conversationsLoading ? 'Cargando...' : `Última actualización: ${new Date().toLocaleTimeString()}`}
                  </span>
                  <Button 
                    size="sm" 
                    variant="outline" 
                    onClick={syncN8NConversations}
                    disabled={isSyncing}
                  >
                    <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
              </div>
              
              {conversations.length === 0 ? (
                <div className="text-center py-8">
                  <MessageCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    No hay conversaciones
                  </h3>
                  <p className="text-gray-500 mb-4">
                    Las conversaciones aparecerán aquí cuando los usuarios interactúen con tus asistentes.
                  </p>
                  <Button onClick={syncN8NConversations} disabled={isSyncing}>
                    {isSyncing ? 'Sincronizando...' : 'Buscar Conversaciones'}
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {conversations.slice(0, 10).map((conversation: any) => {
                    const isExpanded = expandedConversations.has(conversation.id);
                    return (
                      <div 
                        key={conversation.id} 
                        className="border border-gray-200 rounded-lg hover:shadow-sm transition-shadow"
                      >
                        {/* Conversation Header */}
                        <div 
                          className="p-4 cursor-pointer"
                          onClick={() => toggleConversation(conversation.id)}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              {isExpanded ? 
                                <ChevronDown className="h-4 w-4 text-gray-400" /> : 
                                <ChevronRight className="h-4 w-4 text-gray-400" />
                              }
                              <span className="font-medium">{conversation.assistantName}</span>
                              <span className={`px-2 py-1 text-xs rounded-full ${
                                conversation.isHumanTaken
                                  ? 'bg-orange-100 text-orange-800'
                                  : conversation.status === 'active' 
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-gray-100 text-gray-600'
                              }`}>
                                {conversation.isHumanTaken ? '👤 Humano' : conversation.status}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-gray-500">
                                {conversation.messageCount} mensajes
                              </span>
                              
                              {/* Human Takeover Controls - Always Visible for Testing */}
                              <div className="flex items-center gap-1">
                                {conversation.isHumanTaken ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      releaseConversation(conversation.id);
                                    }}
                                    className="text-xs h-7 px-2 bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100"
                                  >
                                    <BotOff className="h-3 w-3 mr-1" />
                                    Liberar al AI
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      takeControlOfConversation(conversation.id);
                                    }}
                                    className="text-xs h-7 px-2 bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100"
                                  >
                                    <UserCheck className="h-3 w-3 mr-1" />
                                    Tomar Control
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                          <p className="text-sm text-gray-600">
                            Sesión: {conversation.sessionId}
                          </p>
                          <p className="text-xs text-gray-400">
                            {new Date(conversation.startedAt).toLocaleString()}
                          </p>
                        </div>

                        {/* Expanded Messages */}
                        {isExpanded && (
                          <div className="border-t border-gray-100 bg-gray-50 p-4 max-h-96 overflow-y-auto">
                            <div className="space-y-3">
                              {conversation.messages && conversation.messages.length > 0 ? (
                                conversation.messages.map((message: any, index: number) => {
                                  // Log message data for debugging
                                  if (message.content && message.content.includes('iframe')) {
                                    console.log('Message with iframe found:', message.id, message.content);
                                  }
                                  return (
                                    <div 
                                      key={index}
                                      className={`flex gap-3 ${
                                        message.sender === 'user' ? 'justify-end' : 'justify-start'
                                      }`}
                                    >
                                    {message.sender === 'ai' && (
                                      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                                        <Bot className="h-4 w-4 text-blue-600" />
                                      </div>
                                    )}
                                    {message.sender === 'human' && (
                                      <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                                        <UserCheck className="h-4 w-4 text-orange-600" />
                                      </div>
                                    )}
                                    
                                    <div className={`max-w-md p-3 rounded-lg relative group ${
                                      message.sender === 'user' 
                                        ? 'bg-blue-500 text-white' 
                                        : message.sender === 'human'
                                          ? 'bg-orange-500 text-white'
                                          : 'bg-white text-gray-800 border border-gray-200'
                                    }`}>
                                      {/* Delete button */}
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          deleteMessage(message.id, conversation.id);
                                        }}
                                        className={`absolute -top-2 -right-2 w-6 h-6 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-red-500 hover:bg-red-600 text-white`}
                                        title="Eliminar mensaje"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                      
                                      <div className="text-sm">
                                        {formatMessageContent(message.content)}
                                      </div>
                                      {message.timestamp && (
                                        <div className={`text-xs mt-1 ${
                                          message.sender === 'user' 
                                            ? 'text-blue-100' 
                                            : message.sender === 'human'
                                              ? 'text-orange-100'
                                              : 'text-gray-500'
                                        }`}>
                                          {new Date(message.timestamp).toLocaleTimeString()}
                                        </div>
                                      )}
                                    </div>

                                    {message.sender === 'user' && (
                                      <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                                        <User className="h-4 w-4 text-gray-600" />
                                      </div>
                                    )}
                                  </div>
                                  );
                                })
                              ) : (
                                <div className="text-center text-gray-500 py-4">
                                  No hay mensajes en esta conversación
                                </div>
                              )}
                            </div>
                            
                            {/* Human Chat Interface */}
                            {isExpanded && conversation.isHumanTaken && (
                              <div className="border-t border-orange-200 bg-orange-50 p-4">
                                <div className="flex items-center gap-2 mb-3">
                                  <UserCheck className="h-4 w-4 text-orange-600" />
                                  <span className="text-sm font-medium text-orange-800">
                                    Modo de Control Humano Activo
                                  </span>
                                </div>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    placeholder="Escribe tu respuesta..."
                                    value={messageInputs[conversation.id] || ''}
                                    onChange={(e) => setMessageInputs(prev => ({
                                      ...prev,
                                      [conversation.id]: e.target.value
                                    }))}
                                    onKeyPress={(e) => {
                                      if (e.key === 'Enter' && !sendingMessages.has(conversation.id)) {
                                        sendHumanMessage(conversation.id);
                                      }
                                    }}
                                    className="flex-1 px-3 py-2 border border-orange-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                                    disabled={sendingMessages.has(conversation.id)}
                                  />
                                  <Button
                                    size="sm"
                                    onClick={() => sendHumanMessage(conversation.id)}
                                    disabled={!messageInputs[conversation.id]?.trim() || sendingMessages.has(conversation.id)}
                                    className="bg-orange-500 hover:bg-orange-600 text-white"
                                  >
                                    {sendingMessages.has(conversation.id) ? (
                                      <RefreshCw className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Send className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                                <p className="text-xs text-orange-600 mt-2">
                                  💡 Tip: Los mensajes se envían en tiempo real al usuario. Cuando liberes la conversación, el AI retomará con todo el contexto.
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  
                  {conversations.length > 10 && (
                    <div className="text-center pt-4">
                      <p className="text-sm text-gray-500">
                        Mostrando 10 de {conversations.length} conversaciones
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Assistants Performance */}
            {assistants && (assistants as any).length > 0 && (
              <div className="bg-white rounded-xl border border-gray-100 p-6">
                <h2 className="text-xl font-bold mb-6" style={{ color: textColor }}>
                  Rendimiento de Asistentes
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {(assistants as any).map((assistant: any) => (
                    <div 
                      key={assistant.id} 
                      className="p-4 border border-gray-200 rounded-lg hover:shadow-sm transition-shadow"
                    >
                      <div className="flex items-center mb-3">
                        {assistant.logo ? (
                          <img 
                            src={assistant.logo} 
                            alt={assistant.name}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                        ) : (
                          <div 
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                            style={{ backgroundColor: primaryColor }}
                          >
                            {assistant.name.charAt(0)}
                          </div>
                        )}
                        <div className="ml-3">
                          <h3 className="font-semibold" style={{ color: textColor }}>
                            {assistant.name}
                          </h3>
                          <span className={`inline-block px-2 py-1 text-xs rounded-full ${
                            assistant.isActive 
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {assistant.isActive ? 'Activo' : 'Inactivo'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">Conversaciones:</span>
                          <span className="font-medium">0</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Mensajes:</span>
                          <span className="font-medium">0</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Tasa de éxito:</span>
                          <span className="font-medium text-green-600">N/A</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}