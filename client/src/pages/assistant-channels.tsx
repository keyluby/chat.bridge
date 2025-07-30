import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import FacebookMessengerIntegration from "@/components/FacebookMessengerIntegration";
import InstagramDirectIntegration from "@/components/InstagramDirectIntegration";
import EvolutionWhatsAppIntegration from "@/components/EvolutionWhatsAppIntegration";
import { 
  ArrowLeft,
  Bot,
  MessageSquare,
  Smartphone,
  Camera,
  CheckCircle,
  XCircle,
  Info,
  Settings2,
  Zap,
  Globe,
  Clock,
  MessageCircle,
  Image,
  Mic,
  FileText,
  Palette,
  Volume2,
  Eye,
  Users,
  Share2,
  AlertTriangle
} from "lucide-react";
import { SiWhatsapp, SiFacebook, SiInstagram } from "react-icons/si";
import { Facebook, Instagram } from "lucide-react";

const AGENCY_ID = 1;

export default function AssistantChannels() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const assistantId = params.id ? parseInt(params.id) : null;

  // Fetch assistant data
  const { data: assistant, isLoading: assistantLoading } = useQuery({
    queryKey: [`/api/assistants/${assistantId}`],
    queryFn: async () => {
      if (!assistantId) throw new Error('Assistant ID is required');
      const response = await fetch(`/api/assistants/${assistantId}`);
      if (!response.ok) throw new Error('Failed to fetch assistant');
      return response.json();
    },
    enabled: !!assistantId,
  });

  // Fetch social media integrations
  const { data: socialIntegrations = [], isLoading: integrationsLoading } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/social-media`],
    queryFn: async () => {
      if (!assistantId) return [];
      const response = await fetch(`/api/assistants/${assistantId}/social-media`);
      if (!response.ok) throw new Error('Failed to fetch social media integrations');
      return response.json();
    },
    enabled: !!assistantId,
  });

  // Channel configuration states with advanced features
  const [whatsappConfig, setWhatsappConfig] = useState({
    enableHumanizedResponses: false,
    enableMessageBuffer: false,
    enableAudioProcessing: true,
    enableImageProcessing: true,
    enableDocumentProcessing: true,
    responseDelaySeconds: 2,
    bufferDelaySeconds: 5,
    maxResponseMessages: 3
  });

  const [facebookConfig, setFacebookConfig] = useState({
    enableHumanizedResponses: false,
    enableMessageBuffer: false,
    enableImageProcessing: true,
    enableStoryReplies: false,
    responseDelaySeconds: 1,
    bufferDelaySeconds: 3,
    maxResponseMessages: 2
  });

  const [instagramConfig, setInstagramConfig] = useState({
    enableHumanizedResponses: false,
    enableMessageBuffer: false,
    enableImageProcessing: true,
    enableStoryReplies: true,
    enableReelsComments: false,
    responseDelaySeconds: 2,
    bufferDelaySeconds: 4,
    maxResponseMessages: 2
  });

  // Get integration status for each platform
  const whatsappIntegration = socialIntegrations.find((int: any) => int.platform === 'whatsapp');
  const facebookIntegration = socialIntegrations.find((int: any) => int.platform === 'facebook');
  const instagramIntegration = socialIntegrations.find((int: any) => int.platform === 'instagram');

  const renderChannelStatus = (integration: any, platform: string) => {
    if (!integration) {
      return (
        <Badge variant="secondary" className="bg-gray-100 text-gray-600">
          <XCircle className="h-3 w-3 mr-1" />
          No configurado
        </Badge>
      );
    }

    if (integration.status === 'active') {
      return (
        <Badge variant="default" className="bg-green-500 text-white">
          <CheckCircle className="h-3 w-3 mr-1" />
          Conectado
        </Badge>
      );
    }

    return (
      <Badge variant="destructive">
        <XCircle className="h-3 w-3 mr-1" />
        Error
      </Badge>
    );
  };

  const renderFeatureSwitch = (
    label: string, 
    description: string, 
    checked: boolean, 
    onChange: (checked: boolean) => void,
    icon?: React.ReactNode,
    disabled?: boolean
  ) => (
    <div className={`flex items-center justify-between p-4 bg-gray-50 rounded-lg ${disabled ? 'opacity-60' : ''}`}>
      <div className="flex items-start gap-3">
        {icon && <div className="text-gray-500 mt-0.5">{icon}</div>}
        <div>
          <label className="text-sm font-medium text-gray-900 cursor-pointer">
            {label}
          </label>
          <p className="text-xs text-gray-600 mt-1">{description}</p>
        </div>
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
      />
    </div>
  );

  if (assistantLoading || integrationsLoading) {
    return (
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Cargando configuración de canales...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!assistant) {
    return (
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <XCircle className="h-8 w-8 text-red-500 mx-auto mb-2" />
            <p className="text-gray-600">No se pudo cargar el asistente</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />
      <div className="flex-1 overflow-auto">
        {/* Header */}
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <div className="flex items-center space-x-4">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLocation('/assistants')}
                  className="flex items-center gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Volver
                </Button>

                <div className="flex items-center space-x-2">
                  <MessageSquare className="h-5 w-5 text-blue-600" />
                  <div>
                    <h1 className="text-lg font-semibold text-gray-900">Configuración de Canales</h1>
                    <p className="text-sm text-gray-500">
                      {assistant.name} - Gestiona los canales de comunicación
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Assistant Info Card */}
          <Card className="mb-8">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-gradient-to-br from-green-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg">
                  {assistant.logo ? (
                    <img 
                      src={assistant.logo} 
                      alt={assistant.name} 
                      className="w-full h-full object-cover rounded-2xl"
                    />
                  ) : (
                    <Bot className="h-8 w-8 text-white" />
                  )}
                </div>
                <div className="flex-1">
                  <h2 className="text-2xl font-bold text-gray-900">{assistant.name}</h2>
                  <p className="text-gray-600">
                    Cliente: {assistant.clientName || 'Sin cliente asignado'}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <Globe className="h-4 w-4 text-gray-500" />
                    <span className="text-sm text-gray-600">
                      {assistant.n8nWebhookUrl ? 'N8N Conectado' : 'Webhook Pendiente'}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <Badge 
                    variant={assistant.isActive ? 'default' : 'secondary'}
                    className={assistant.isActive 
                      ? 'bg-green-500 hover:bg-green-600 text-white' 
                      : 'bg-gray-400 text-white'
                    }
                  >
                    {assistant.isActive ? 'Activo' : 'Inactivo'}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Channels Configuration */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings2 className="h-5 w-5" />
                Configuración por Canal
              </CardTitle>
              <p className="text-sm text-gray-600">
                Configura las funcionalidades avanzadas que se aplicarán a cada canal de comunicación
              </p>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="whatsapp" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="whatsapp" className="flex items-center gap-2">
                    <SiWhatsapp className="h-4 w-4" />
                    WhatsApp
                    {renderChannelStatus(whatsappIntegration, 'whatsapp')}
                  </TabsTrigger>
                  <TabsTrigger value="facebook" className="flex items-center gap-2">
                    <SiFacebook className="h-4 w-4" />
                    Facebook
                    {renderChannelStatus(facebookIntegration, 'facebook')}
                  </TabsTrigger>
                  <TabsTrigger value="instagram" className="flex items-center gap-2">
                    <SiInstagram className="h-4 w-4" />
                    Instagram
                    {renderChannelStatus(instagramIntegration, 'instagram')}
                  </TabsTrigger>
                </TabsList>

                {/* WhatsApp Configuration */}
                <TabsContent value="whatsapp" className="space-y-6 mt-6">
                  <div className="flex items-center gap-3 mb-4">
                    <SiWhatsapp className="h-6 w-6 text-green-600" />
                    <div>
                      <h3 className="text-lg font-semibold">WhatsApp Business</h3>
                      <p className="text-sm text-gray-600">
                        Configuración específica para mensajes de WhatsApp
                      </p>
                    </div>
                  </div>

                  {!whatsappIntegration && (
                    <Alert>
                      <Info className="h-4 w-4" />
                      <AlertDescription>
                        WhatsApp no está configurado para este asistente. 
                        <Button variant="link" className="p-0 h-auto ml-2">
                          Configurar WhatsApp
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-3">
                        Funcionalidades de Respuesta
                      </h4>
                      <div className="space-y-3">
                        {renderFeatureSwitch(
                          "Respuestas Humanizadas",
                          "Divide respuestas largas en múltiples mensajes con pausas naturales",
                          whatsappConfig.enableHumanizedResponses,
                          (checked) => setWhatsappConfig(prev => ({ ...prev, enableHumanizedResponses: checked })),
                          <MessageCircle className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Buffer de Mensajes",
                          "Agrupa mensajes consecutivos del usuario antes de procesarlos",
                          whatsappConfig.enableMessageBuffer,
                          (checked) => setWhatsappConfig(prev => ({ ...prev, enableMessageBuffer: checked })),
                          <Clock className="h-4 w-4" />
                        )}
                      </div>
                    </div>

                    <Separator />

                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-3">
                        Procesamiento de Contenido
                      </h4>
                      <div className="space-y-3">
                        {renderFeatureSwitch(
                          "Procesamiento de Audio",
                          "Transcribe automáticamente mensajes de voz usando Whisper AI",
                          whatsappConfig.enableAudioProcessing,
                          (checked) => setWhatsappConfig(prev => ({ ...prev, enableAudioProcessing: checked })),
                          <Mic className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Procesamiento de Imágenes",
                          "Analiza automáticamente imágenes usando GPT-4 Vision",
                          whatsappConfig.enableImageProcessing,
                          (checked) => setWhatsappConfig(prev => ({ ...prev, enableImageProcessing: checked })),
                          <Image className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Procesamiento de Documentos",
                          "Extrae texto de documentos PDF y otros archivos",
                          whatsappConfig.enableDocumentProcessing,
                          (checked) => setWhatsappConfig(prev => ({ ...prev, enableDocumentProcessing: checked })),
                          <FileText className="h-4 w-4" />
                        )}
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Facebook Configuration */}
                <TabsContent value="facebook" className="space-y-6 mt-6">
                  <div className="flex items-center gap-3 mb-4">
                    <SiFacebook className="h-6 w-6 text-blue-600" />
                    <div>
                      <h3 className="text-lg font-semibold">Facebook Messenger</h3>
                      <p className="text-sm text-gray-600">
                        Configuración específica para mensajes de Facebook
                      </p>
                    </div>
                  </div>

                  {!facebookIntegration && (
                    <Alert>
                      <Info className="h-4 w-4" />
                      <AlertDescription>
                        Facebook Messenger no está configurado para este asistente.
                        <Button variant="link" className="p-0 h-auto ml-2">
                          Configurar Facebook
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-3">
                        Funcionalidades de Respuesta
                      </h4>
                      <div className="space-y-3">
                        {renderFeatureSwitch(
                          "Respuestas Humanizadas",
                          "Divide respuestas largas en múltiples mensajes",
                          facebookConfig.enableHumanizedResponses,
                          (checked) => setFacebookConfig(prev => ({ ...prev, enableHumanizedResponses: checked })),
                          <MessageCircle className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Buffer de Mensajes",
                          "Agrupa mensajes consecutivos antes de procesarlos",
                          facebookConfig.enableMessageBuffer,
                          (checked) => setFacebookConfig(prev => ({ ...prev, enableMessageBuffer: checked })),
                          <Clock className="h-4 w-4" />
                        )}
                      </div>
                    </div>

                    <Separator />

                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-3">
                        Procesamiento de Contenido
                      </h4>
                      <div className="space-y-3">
                        {renderFeatureSwitch(
                          "Procesamiento de Imágenes",
                          "Analiza automáticamente imágenes compartidas",
                          facebookConfig.enableImageProcessing,
                          (checked) => setFacebookConfig(prev => ({ ...prev, enableImageProcessing: checked })),
                          <Image className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Respuestas a Stories",
                          "Permite responder a mensajes enviados desde Stories",
                          facebookConfig.enableStoryReplies,
                          (checked) => setFacebookConfig(prev => ({ ...prev, enableStoryReplies: checked })),
                          <Eye className="h-4 w-4" />
                        )}
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Instagram Configuration */}
                <TabsContent value="instagram" className="space-y-6 mt-6">
                  <div className="flex items-center gap-3 mb-4">
                    <SiInstagram className="h-6 w-6 text-pink-600" />
                    <div>
                      <h3 className="text-lg font-semibold">Instagram Direct</h3>
                      <p className="text-sm text-gray-600">
                        Configuración específica para mensajes de Instagram
                      </p>
                    </div>
                  </div>

                  {!instagramIntegration && (
                    <Alert>
                      <Info className="h-4 w-4" />
                      <AlertDescription>
                        Instagram Direct no está configurado para este asistente.
                        <Button variant="link" className="p-0 h-auto ml-2">
                          Configurar Instagram
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-3">
                        Funcionalidades de Respuesta
                      </h4>
                      <div className="space-y-3">
                        {renderFeatureSwitch(
                          "Respuestas Humanizadas",
                          "Divide respuestas largas para mejor experiencia móvil",
                          instagramConfig.enableHumanizedResponses,
                          (checked) => setInstagramConfig(prev => ({ ...prev, enableHumanizedResponses: checked })),
                          <MessageCircle className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Buffer de Mensajes",
                          "Agrupa mensajes consecutivos antes de procesarlos",
                          instagramConfig.enableMessageBuffer,
                          (checked) => setInstagramConfig(prev => ({ ...prev, enableMessageBuffer: checked })),
                          <Clock className="h-4 w-4" />
                        )}
                      </div>
                    </div>

                    <Separator />

                    <div>
                      <h4 className="text-sm font-medium text-gray-900 mb-3">
                        Procesamiento de Contenido
                      </h4>
                      <div className="space-y-3">
                        {renderFeatureSwitch(
                          "Procesamiento de Imágenes",
                          "Analiza automáticamente imágenes compartidas",
                          instagramConfig.enableImageProcessing,
                          (checked) => setInstagramConfig(prev => ({ ...prev, enableImageProcessing: checked })),
                          <Image className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Respuestas a Stories",
                          "Permite responder a mensajes enviados desde Stories",
                          instagramConfig.enableStoryReplies,
                          (checked) => setInstagramConfig(prev => ({ ...prev, enableStoryReplies: checked })),
                          <Eye className="h-4 w-4" />
                        )}

                        {renderFeatureSwitch(
                          "Comentarios en Reels",
                          "Habilitar respuestas automáticas a comentarios en Reels",
                          instagramConfig.enableReelsComments,
                          (checked) => setInstagramConfig(prev => ({ ...prev, enableReelsComments: checked })),
                          <Camera className="h-4 w-4" />
                        )}
                      </div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Social Media Integration Cards */}
          <div className="mt-8 space-y-6">
            <div className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-gray-600" />
              <h3 className="text-sm font-medium text-gray-900">Configuración de Integración</h3>
            </div>

            {/* Facebook/Meta Integration */}
            <Card className="border-blue-200">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Facebook className="h-4 w-4 text-blue-600" />
                  Facebook Messenger
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-700">Conecta tu asistente con Facebook Messenger usando Meta Graph API</p>
                    <p className="text-xs text-gray-500">Responde automáticamente a mensajes en tu página de Facebook con integración oficial de META</p>
                  </div>

                  {/* Facebook Messenger Integration Component */}
                  <FacebookMessengerIntegration assistantId={assistant?.id || 0} />

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-blue-600 mt-0.5" />
                      <div className="text-xs text-blue-800">
                        <p className="font-medium mb-2">Funcionalidades incluidas:</p>
                        <ul className="space-y-1 text-blue-700">
                          <li>• Respuestas automáticas con IA</li>
                          <li>• Procesamiento de imágenes y audio</li>
                          <li>• Integración con N8N webhooks</li>
                          <li>• Control humano en tiempo real</li>
                          <li>• Historial de conversaciones</li>
                          <li>• API oficial de META Graph API</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 text-amber-600 mt-0.5" />
                      <div className="text-xs text-amber-800">
                        <p className="font-medium mb-1">Requisitos para configurar:</p>
                        <ul className="space-y-1 text-amber-700">
                          <li>• Página de Facebook Business verificada</li>
                          <li>• Meta for Developers app configurada</li>
                          <li>• Permisos pages_messaging aprobados</li>
                          <li>• Webhook verificado por Meta</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Instagram Integration */}
            <Card className="border-pink-200">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Instagram className="h-4 w-4 text-pink-600" />
                  Instagram Direct
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-700">Conecta tu asistente con Instagram Direct Messages usando Meta Graph API</p>
                    <p className="text-xs text-gray-500">Responde automáticamente a mensajes directos en Instagram con integración oficial de META</p>
                  </div>

                  {/* Instagram Direct Integration Component */}
                  <InstagramDirectIntegration assistantId={assistant?.id || 0} />

                  <div className="bg-pink-50 border border-pink-200 rounded-lg p-4">
                    <div className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-pink-600 mt-0.5" />
                      <div className="text-xs text-pink-800">
                        <p className="font-medium mb-2">Funcionalidades incluidas:</p>
                        <ul className="space-y-1 text-pink-700">
                          <li>• Respuestas automáticas con IA</li>
                          <li>• Procesamiento de imágenes y multimedia</li>
                          <li>• Integración con N8N webhooks</li>
                          <li>• Control humano en tiempo real</li>
                          <li>• Historial de conversaciones</li>
                          <li>• API oficial de Instagram Graph API</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 text-amber-600 mt-0.5" />
                      <div className="text-xs text-amber-800">
                        <p className="font-medium mb-1">Requisitos para configurar:</p>
                        <ul className="space-y-1 text-amber-700">
                          <li>• Instagram Business Account</li>
                          <li>• Meta for Developers app configurada</li>
                          <li>• Permisos instagram_basic aprobados</li>
                          <li>• Webhook verificado por Meta</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* WhatsApp Integration with Evolution API */}
            <Card className="border-green-200">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <MessageCircle className="h-4 w-4 text-green-600" />
                  WhatsApp con Evolution API
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-sm text-gray-700">Conecta tu asistente con WhatsApp usando Evolution API</p>
                    <p className="text-xs text-gray-500">Integración open source y fácil de configurar con todas las funcionalidades avanzadas (buffer de mensajes, respuestas humanizadas, etc.)</p>
                  </div>

                  {/* WhatsApp Status Check */}
                  <EvolutionWhatsAppIntegration assistantId={assistant?.id} isClientView={false} />

                  <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-green-600 mt-0.5" />
                      <div className="text-xs text-green-800">
                        <p className="font-medium mb-2">Funcionalidades incluidas automáticamente:</p>
                        <ul className="space-y-1 text-green-700">
                          <li>• Buffer de mensajes inteligente (configurado arriba)</li>
                          <li>• Respuestas humanizadas (timing natural entre mensajes)</li>
                          <li>• Transcripción de audio con OpenAI Whisper</li>
                          <li>• Análisis de imágenes con GPT-4o Vision</li>
                          <li>• Integración completa con N8N webhooks</li>
                          <li>• Control humano en tiempo real desde dashboard</li>
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 text-blue-600 mt-0.5" />
                      <div className="text-xs text-blue-800">
                        <p className="font-medium mb-1">Proceso de configuración:</p>
                        <ol className="space-y-1 text-blue-700 list-decimal list-inside">
                          <li>Haz clic en "Configurar WhatsApp con Evolution API"</li>
                          <li>Ingresa la URL de tu servidor Evolution API</li>
                          <li>Proporciona tu API Key de Evolution</li>
                          <li>Escanea el código QR con WhatsApp</li>
                          <li>¡Listo! Tu asistente estará disponible en WhatsApp</li>
                        </ol>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Alert className="mt-6">
            <Info className="h-4 w-4" />
            <AlertDescription className="text-sm">
              Las configuraciones avanzadas de cada canal se aplicarán automáticamente cuando el asistente procese mensajes. 
              Los cambios se guardan automáticamente y toman efecto inmediatamente.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    </div>
  );
}