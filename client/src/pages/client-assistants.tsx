import { useQuery, useMutation } from "@tanstack/react-query";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { Bot, Settings, BarChart3, ExternalLink, CheckCircle, XCircle } from "lucide-react";
import ClientSidebar from "@/components/ClientSidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { queryClient } from "@/lib/queryClient";
import type { Agency, Client, Assistant } from "@shared/schema";

export default function ClientAssistants() {
  const [clientSession] = useSessionStorage("clientSession", null);
  const [, setLocation] = useLocation();
  const params = useParams();

  // Get client ID from URL params (for agency view) or session (for client direct login)
  const clientId = params?.id ? parseInt(params.id as string) : (clientSession as any)?.clientId;
  const isAgencyView = !!params?.id; // If accessing via /client/:id/assistants, it's agency view

  // Only redirect to login if it's not an agency view and no client session
  useEffect(() => {
    if (!isAgencyView && !clientSession) {
      setLocation("/client-login");
    }
  }, [clientSession, setLocation, isAgencyView]);

  // Fetch client data
  const { data: client, isLoading: clientLoading } = useQuery<Client>({
    queryKey: ['/api/clients', clientId],
    enabled: !!clientId
  });

  // Fetch agency data for branding
  const { data: agency, isLoading: agencyLoading } = useQuery<Agency>({
    queryKey: ['/api/agencies', client?.agencyId],
    enabled: !!client?.agencyId
  });

  // Fetch client assistants
  const { data: assistants, isLoading: assistantsLoading } = useQuery<Assistant[]>({
    queryKey: ['/api/clients', clientId, 'assistants'],
    enabled: !!clientId
  });

  // Only check client session if not in agency view
  if (!isAgencyView && !clientSession) {
    return null; // Will redirect
  }

  if (clientLoading || assistantsLoading || agencyLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando asistentes...</p>
        </div>
      </div>
    );
  }

  const primaryColor = agency?.primaryColor || "#2563eb";
  const backgroundColor = agency?.backgroundColor || "#f8fafc";
  const textColor = agency?.textColor || "#1e293b";

  const handleViewWidget = (assistantId: number) => {
    if (isAgencyView) {
      setLocation(`/client/${clientId}/widget/${assistantId}`);
    } else {
      setLocation(`/client-widget/${assistantId}`);
    }
  };

  const handleViewAnalytics = (assistantId: number) => {
    const baseUrl = isAgencyView ? `/client/${clientId}` : "";
    setLocation(`${baseUrl}/client-conversations?assistant=${assistantId}`);
  };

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
                  Asistentes IA
                </h1>
                <p className="text-gray-600">
                  Gestiona y configura tus asistentes de inteligencia artificial
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-auto p-6">
          {assistants && assistants.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {assistants.map((assistant) => (
                <Card key={assistant.id} className="border border-gray-200 hover:shadow-lg transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        {assistant.logo ? (
                          <img 
                            src={assistant.logo} 
                            alt={`${assistant.name} logo`}
                            className="w-10 h-10 rounded-lg object-cover"
                          />
                        ) : (
                          <div 
                            className="w-10 h-10 rounded-lg flex items-center justify-center"
                            style={{ backgroundColor: `${primaryColor}20` }}
                          >
                            <Bot className="w-5 h-5" style={{ color: primaryColor }} />
                          </div>
                        )}
                        <div>
                          <CardTitle className="text-lg" style={{ color: textColor }}>
                            {assistant.name}
                          </CardTitle>
                          {assistant.webhookVerified ? (
                            <Badge variant="secondary" className="bg-green-100 text-green-800 mt-1">
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Verificado
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="bg-red-100 text-red-800 mt-1">
                              <XCircle className="w-3 h-3 mr-1" />
                              No verificado
                            </Badge>
                          )}
                        </div>
                      </div>
                      <Badge 
                        variant={assistant.isActive ? "default" : "secondary"}
                        style={assistant.isActive ? { backgroundColor: primaryColor } : {}}
                      >
                        {assistant.isActive ? "Activo" : "Inactivo"}
                      </Badge>
                    </div>
                  </CardHeader>
                  
                  <CardContent className="pt-0">
                    <div className="space-y-3">
                      <div className="text-sm text-gray-600">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">URL del Webhook:</span>
                        </div>
                        <div className="mt-1 p-2 bg-gray-50 rounded text-xs font-mono truncate">
                          {assistant.n8nWebhookUrl || "No configurado"}
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => handleViewWidget(assistant.id)}
                        >
                          <Settings className="w-4 h-4 mr-2" />
                          Widget
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => handleViewAnalytics(assistant.id)}
                        >
                          <BarChart3 className="w-4 h-4 mr-2" />
                          Analítica
                        </Button>
                      </div>

                      {assistant.n8nWebhookUrl && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full text-xs"
                          onClick={() => assistant.n8nWebhookUrl && window.open(assistant.n8nWebhookUrl, '_blank')}
                        >
                          <ExternalLink className="w-3 h-3 mr-1" />
                          Ver Webhook en N8N
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <Bot className="w-16 h-16 mx-auto text-gray-400 mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                No tienes asistentes configurados
              </h3>
              <p className="text-gray-600 mb-6">
                Contacta con tu agencia para que configure asistentes IA para tu negocio
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}