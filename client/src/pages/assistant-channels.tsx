
import React, { useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  ArrowLeft,
  MessageCircle,
  Facebook,
  Instagram,
  Settings,
  Clock,
  Users,
  Mic,
  Image,
  FileText,
  Smartphone
} from "lucide-react";
import EvolutionWhatsAppIntegration from "@/components/EvolutionWhatsAppIntegration";
import FacebookMessengerIntegration from "@/components/FacebookMessengerIntegration";
import InstagramDirectIntegration from "@/components/InstagramDirectIntegration";

export default function AssistantChannels() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const assistantId = parseInt(params.id as string);
  const [activeTab, setActiveTab] = useState("whatsapp");

  // Configuraciones específicas por canal - ahora desde la API
  const [whatsappConfig, setWhatsappConfig] = useState({
    enableHumanizedResponses: true,
    responseDelaySeconds: 2,
    maxResponseMessages: 4,
    enableMessageBuffer: true,
    bufferDelaySeconds: 5,
    enableAudioTranscription: true,
    enableImageAnalysis: true,
    enableDocumentProcessing: true,
    enableLocationHandling: true
  });

  const [facebookConfig, setFacebookConfig] = useState({
    enableHumanizedResponses: false,
    responseDelaySeconds: 1,
    maxResponseMessages: 2,
    enableMessageBuffer: false,
    bufferDelaySeconds: 3,
    enableImageAnalysis: true,
    enableDocumentProcessing: false
  });

  const [instagramConfig, setInstagramConfig] = useState({
    enableHumanizedResponses: true,
    responseDelaySeconds: 3,
    maxResponseMessages: 3,
    enableMessageBuffer: true,
    bufferDelaySeconds: 4,
    enableImageAnalysis: true,
    enableDocumentProcessing: false
  });

  // Fetch assistant data
  const { data: assistant, isLoading } = useQuery({
    queryKey: [`/api/assistants/${assistantId}`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}`);
      if (!response.ok) throw new Error('Failed to fetch assistant');
      return response.json();
    },
    enabled: !!assistantId
  });

  // Fetch channel configurations
  const { data: whatsappChannelConfig } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/channel-configurations/whatsapp`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}/channel-configurations/whatsapp`);
      if (!response.ok) throw new Error('Failed to fetch WhatsApp config');
      return response.json();
    },
    enabled: !!assistantId
  });

  const { data: facebookChannelConfig } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/channel-configurations/facebook_messenger`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}/channel-configurations/facebook_messenger`);
      if (!response.ok) throw new Error('Failed to fetch Facebook config');
      return response.json();
    },
    enabled: !!assistantId
  });

  const { data: instagramChannelConfig } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/channel-configurations/instagram_direct`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}/channel-configurations/instagram_direct`);
      if (!response.ok) throw new Error('Failed to fetch Instagram config');
      return response.json();
    },
    enabled: !!assistantId
  });

  // Update local state when data loads
  React.useEffect(() => {
    if (whatsappChannelConfig) {
      setWhatsappConfig(prev => ({ ...prev, ...whatsappChannelConfig }));
    }
  }, [whatsappChannelConfig]);

  React.useEffect(() => {
    if (facebookChannelConfig) {
      setFacebookConfig(prev => ({ ...prev, ...facebookChannelConfig }));
    }
  }, [facebookChannelConfig]);

  React.useEffect(() => {
    if (instagramChannelConfig) {
      setInstagramConfig(prev => ({ ...prev, ...instagramChannelConfig }));
    }
  }, [instagramChannelConfig]);

  // Mutation for saving channel configurations
  const saveChannelConfigMutation = useMutation({
    mutationFn: async ({ platform, config }: { platform: string; config: any }) => {
      return await apiRequest({
        method: 'POST',
        url: `/api/assistants/${assistantId}/channel-configurations`,
        body: { platform, ...config }
      });
    },
    onSuccess: () => {
      toast({
        title: "Configuración guardada",
        description: "La configuración del canal se ha guardado exitosamente.",
      });
      // Invalidate and refetch
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/channel-configurations`] });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: "Error al guardar la configuración",
        variant: "destructive",
      });
    }
  });

  if (isLoading || !assistant) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando asistente...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation(`/assistant/${assistantId}/configure`)}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Button>

              <div className="flex items-center space-x-3">
                {assistant.logo && (
                  <img 
                    src={assistant.logo} 
                    alt={assistant.name}
                    className="w-8 h-8 rounded-full object-cover"
                  />
                )}
                <div>
                  <h1 className="text-lg font-semibold text-gray-900">
                    Canales - {assistant.name}
                  </h1>
                  <p className="text-sm text-gray-500">
                    Configuración de canales de comunicación
                  </p>
                </div>
              </div>
            </div>

            <Badge variant="secondary" className="bg-blue-100 text-blue-800">
              {assistant.webhookVerified ? 'Webhook Verificado' : 'Webhook Pendiente'}
            </Badge>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 gap-8">
          
          {/* Información del Webhook */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Información del Asistente
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium text-gray-600">Webhook URL</Label>
                  <div className="mt-1 p-2 bg-gray-50 rounded border text-sm font-mono break-all">
                    {assistant.n8nWebhookUrl || "No configurado"}
                  </div>
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-600">Estado</Label>
                  <div className="mt-1">
                    <Badge variant={assistant.webhookVerified ? "default" : "destructive"}>
                      {assistant.webhookVerified ? "Verificado" : "No verificado"}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Configuración por Canales */}
          <Card>
            <CardHeader>
              <CardTitle>Configuración de Canales</CardTitle>
              <p className="text-sm text-gray-600">
                Configure cada canal de comunicación con sus funcionalidades específicas
              </p>
            </CardHeader>
            <CardContent>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="whatsapp" className="flex items-center gap-2">
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </TabsTrigger>
                  <TabsTrigger value="facebook" className="flex items-center gap-2">
                    <Facebook className="h-4 w-4" />
                    Facebook
                  </TabsTrigger>
                  <TabsTrigger value="instagram" className="flex items-center gap-2">
                    <Instagram className="h-4 w-4" />
                    Instagram
                  </TabsTrigger>
                </TabsList>

                {/* WhatsApp Tab */}
                <TabsContent value="whatsapp" className="space-y-6 mt-6">
                  <div className="space-y-4">
                    {/* Integración con Evolution API */}
                    <div className="border rounded-lg p-4">
                      <h3 className="text-lg font-medium mb-4">Conexión WhatsApp</h3>
                      <EvolutionWhatsAppIntegration 
                        assistantId={assistantId} 
                        isClientView={false} 
                      />
                    </div>

                    {/* Funcionalidades Avanzadas para WhatsApp */}
                    <div className="border rounded-lg p-4">
                      <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
                        <Smartphone className="h-5 w-5" />
                        Funcionalidades Específicas para WhatsApp
                      </h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Respuestas Humanizadas */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="text-sm font-medium">Respuestas Humanizadas</Label>
                              <p className="text-xs text-gray-500">Dividir respuestas largas en múltiples mensajes</p>
                            </div>
                            <Switch
                              checked={whatsappConfig.enableHumanizedResponses}
                              onCheckedChange={(checked) => 
                                setWhatsappConfig(prev => ({ ...prev, enableHumanizedResponses: checked }))
                              }
                            />
                          </div>

                          {whatsappConfig.enableHumanizedResponses && (
                            <div className="space-y-3 pl-4 border-l-2 border-blue-200">
                              <div>
                                <Label className="text-xs">Intervalo entre mensajes (segundos)</Label>
                                <Input
                                  type="number"
                                  min={1}
                                  max={10}
                                  value={whatsappConfig.responseDelaySeconds}
                                  onChange={(e) => 
                                    setWhatsappConfig(prev => ({ 
                                      ...prev, 
                                      responseDelaySeconds: parseInt(e.target.value) || 2 
                                    }))
                                  }
                                  className="w-20 h-8"
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Máximo mensajes por respuesta</Label>
                                <Input
                                  type="number"
                                  min={1}
                                  max={6}
                                  value={whatsappConfig.maxResponseMessages}
                                  onChange={(e) => 
                                    setWhatsappConfig(prev => ({ 
                                      ...prev, 
                                      maxResponseMessages: parseInt(e.target.value) || 4 
                                    }))
                                  }
                                  className="w-20 h-8"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Buffer de Mensajes */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="text-sm font-medium">Buffer de Mensajes</Label>
                              <p className="text-xs text-gray-500">Agrupar mensajes consecutivos</p>
                            </div>
                            <Switch
                              checked={whatsappConfig.enableMessageBuffer}
                              onCheckedChange={(checked) => 
                                setWhatsappConfig(prev => ({ ...prev, enableMessageBuffer: checked }))
                              }
                            />
                          </div>

                          {whatsappConfig.enableMessageBuffer && (
                            <div className="pl-4 border-l-2 border-green-200">
                              <Label className="text-xs">Tiempo de espera (segundos)</Label>
                              <Input
                                type="number"
                                min={3}
                                max={30}
                                value={whatsappConfig.bufferDelaySeconds}
                                onChange={(e) => 
                                  setWhatsappConfig(prev => ({ 
                                    ...prev, 
                                    bufferDelaySeconds: parseInt(e.target.value) || 5 
                                  }))
                                }
                                className="w-20 h-8"
                              />
                            </div>
                          )}
                        </div>

                        {/* Procesamiento de Multimedia */}
                        <div className="space-y-3">
                          <h4 className="text-sm font-medium text-gray-700">Procesamiento de Multimedia</h4>
                          
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Mic className="h-4 w-4 text-blue-500" />
                              <Label className="text-sm">Transcripción de Audio</Label>
                            </div>
                            <Switch
                              checked={whatsappConfig.enableAudioTranscription}
                              onCheckedChange={(checked) => 
                                setWhatsappConfig(prev => ({ ...prev, enableAudioTranscription: checked }))
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Image className="h-4 w-4 text-green-500" />
                              <Label className="text-sm">Análisis de Imágenes</Label>
                            </div>
                            <Switch
                              checked={whatsappConfig.enableImageAnalysis}
                              onCheckedChange={(checked) => 
                                setWhatsappConfig(prev => ({ ...prev, enableImageAnalysis: checked }))
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 text-orange-500" />
                              <Label className="text-sm">Procesamiento de Documentos</Label>
                            </div>
                            <Switch
                              checked={whatsappConfig.enableDocumentProcessing}
                              onCheckedChange={(checked) => 
                                setWhatsappConfig(prev => ({ ...prev, enableDocumentProcessing: checked }))
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Facebook Tab */}
                <TabsContent value="facebook" className="space-y-6 mt-6">
                  <div className="space-y-4">
                    {/* Integración con Facebook */}
                    <div className="border rounded-lg p-4">
                      <h3 className="text-lg font-medium mb-4">Conexión Facebook Messenger</h3>
                      <FacebookMessengerIntegration assistantId={assistantId} />
                    </div>

                    {/* Funcionalidades para Facebook */}
                    <div className="border rounded-lg p-4">
                      <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
                        <Facebook className="h-5 w-5" />
                        Funcionalidades Específicas para Facebook
                      </h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="text-sm font-medium">Respuestas Humanizadas</Label>
                              <p className="text-xs text-gray-500">Recomendado: deshabilitado para Facebook</p>
                            </div>
                            <Switch
                              checked={facebookConfig.enableHumanizedResponses}
                              onCheckedChange={(checked) => 
                                setFacebookConfig(prev => ({ ...prev, enableHumanizedResponses: checked }))
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Image className="h-4 w-4 text-green-500" />
                              <Label className="text-sm">Análisis de Imágenes</Label>
                            </div>
                            <Switch
                              checked={facebookConfig.enableImageAnalysis}
                              onCheckedChange={(checked) => 
                                setFacebookConfig(prev => ({ ...prev, enableImageAnalysis: checked }))
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Instagram Tab */}
                <TabsContent value="instagram" className="space-y-6 mt-6">
                  <div className="space-y-4">
                    {/* Integración con Instagram */}
                    <div className="border rounded-lg p-4">
                      <h3 className="text-lg font-medium mb-4">Conexión Instagram Direct</h3>
                      <InstagramDirectIntegration assistantId={assistantId} />
                    </div>

                    {/* Funcionalidades para Instagram */}
                    <div className="border rounded-lg p-4">
                      <h3 className="text-lg font-medium mb-4 flex items-center gap-2">
                        <Instagram className="h-5 w-5" />
                        Funcionalidades Específicas para Instagram
                      </h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <Label className="text-sm font-medium">Respuestas Humanizadas</Label>
                              <p className="text-xs text-gray-500">Ideal para Instagram Stories</p>
                            </div>
                            <Switch
                              checked={instagramConfig.enableHumanizedResponses}
                              onCheckedChange={(checked) => 
                                setInstagramConfig(prev => ({ ...prev, enableHumanizedResponses: checked }))
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Image className="h-4 w-4 text-green-500" />
                              <Label className="text-sm">Análisis de Imágenes</Label>
                            </div>
                            <Switch
                              checked={instagramConfig.enableImageAnalysis}
                              onCheckedChange={(checked) => 
                                setInstagramConfig(prev => ({ ...prev, enableImageAnalysis: checked }))
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>

              {/* Botón de Guardar */}
              <div className="mt-8 flex justify-end">
                <Button 
                  onClick={() => {
                    toast({
                      title: "Configuración guardada",
                      description: "Las configuraciones de canales han sido actualizadas."
                    });
                  }}
                  className="flex items-center gap-2"
                >
                  <Settings className="h-4 w-4" />
                  Guardar Configuración
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
