import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { 
  CheckCircle, 
  XCircle, 
  Phone, 
  Settings, 
  Trash2, 
  AlertTriangle, 
  MessageCircle,
  Loader2,
  ExternalLink,
  Smartphone,
  QrCode,
  Server,
  Key,
  Globe,
  Plus,
  Eye,
  EyeOff
} from 'lucide-react';

interface EvolutionWhatsAppInstance {
  id: number;
  instanceName: string;
  instanceId?: string;
  evolutionApiUrl: string;
  phoneNumber?: string;
  displayName?: string;
  qrCode?: string;
  connectionStatus: string;
  webhookUrl?: string;
  webhookToken?: string;
  isActive: boolean;
  lastConnectionAt?: string;
  createdAt: string;
}

interface Assistant {
  id: number;
  name: string;
  client?: {
    id: number;
    name: string;
    };
}

interface EvolutionWhatsAppIntegrationProps {
  assistantId?: number;
  isClientView?: boolean;
}

const EvolutionWhatsAppIntegration: React.FC<EvolutionWhatsAppIntegrationProps> = ({ assistantId, isClientView = false }) => {
  const [isConfiguring, setIsConfiguring] = useState(isClientView); // Auto-abrir en vista cliente
  const [showApiKey, setShowApiKey] = useState(false);
  const [formData, setFormData] = useState({
    instanceName: '',
    displayName: ''
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch assistant information
  const { data: assistant } = useQuery<Assistant>({
    queryKey: [`/api/assistants/${assistantId}`],
    enabled: !!assistantId,
  });

  // Auto-populate instance name based on client name
  React.useEffect(() => {
    if (assistant?.client?.name && !formData.instanceName) {
      const instanceName = assistant.client.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      setFormData(prev => ({
        ...prev,
        instanceName: instanceName
      }));
    }
  }, [assistant, formData.instanceName]);

  // Fetch WhatsApp instance status
  const { data: whatsappInstance, isLoading: instanceLoading } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/whatsapp`],
    enabled: !!assistantId,
  });

  // Create/Update WhatsApp instance mutation
  const createInstanceMutation = useMutation({
    mutationFn: (instanceData: any) => 
      apiRequest(`/api/assistants/${assistantId}/whatsapp`, 'POST', instanceData),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
      setIsConfiguring(false);
      setFormData({ instanceName: '', displayName: '' });
      toast({
        title: "WhatsApp configurado exitosamente",
        description: "Tu asistente ahora está conectado con WhatsApp a través de Evolution API."
      });

      // Don't redirect for client view - stay on current page
      //if (!isClientView && selectedAssistant) {
      //  setLocation(`/assistant/${selectedAssistant.id}/configure`);
      //}
    },
    onError: (error: any) => {
      toast({
        title: "Error de configuración",
        description: error.message || "No se pudo configurar WhatsApp",
        variant: "destructive"
      });
    }
  });

  // Delete WhatsApp instance mutation
  const deleteInstanceMutation = useMutation({
    mutationFn: () => 
      apiRequest(`/api/assistants/${assistantId}/whatsapp`, 'DELETE'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
      toast({
        title: "WhatsApp desconectado",
        description: "La integración con WhatsApp ha sido eliminada."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error al desconectar",
        description: error.message || "No se pudo desconectar WhatsApp",
        variant: "destructive"
      });
    }
  });

  // Handle form submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('🔧 [WhatsApp] Form submitted, preventing default');
    console.log('🔧 [WhatsApp] isClientView:', isClientView);
    console.log('🔧 [WhatsApp] Form data:', formData);
    console.log('🔧 [WhatsApp] Event target:', e.target);
    console.log('🔧 [WhatsApp] Current URL:', window.location.href);

    if (!formData.instanceName) {
      console.log('🔧 [WhatsApp] Missing instance name, showing toast');
      toast({
        title: "Campos requeridos",
        description: "Por favor ingresa el nombre de la instancia.",
        variant: "destructive"
      });
      return;
    }

    console.log('🔧 [WhatsApp] About to call createInstanceMutation.mutate');

    // Use Evolution API configuration from environment variables
    const instanceData = {
      instanceName: formData.instanceName,
      evolutionApiUrl: import.meta.env.VITE_EVOLUTION_API_URL,
      apiKey: import.meta.env.VITE_EVOLUTION_API_KEY,
      displayName: formData.displayName || assistant?.client?.name || formData.instanceName,
      connectionStatus: "connecting",
      webhookUrl: `${window.location.origin}/api/webhook/whatsapp/${assistantId}`,
      webhookToken: crypto.randomUUID()
    };

    console.log('🔧 [WhatsApp] Calling createInstanceMutation.mutate with data:', instanceData);
    createInstanceMutation.mutate(instanceData);
    console.log('🔧 [WhatsApp] createInstanceMutation.mutate called successfully');
  };

  // Handle form input changes
  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Handle instance deletion
  const handleDeleteInstance = () => {
    if (window.confirm('¿Estás seguro de que quieres desconectar WhatsApp? Esto eliminará toda la configuración.')) {
      deleteInstanceMutation.mutate();
    }
  };

  if (!assistantId) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          Selecciona un asistente para configurar WhatsApp.
        </AlertDescription>
      </Alert>
    );
  }

  if (instanceLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="ml-2 text-sm text-gray-600">Verificando configuración...</span>
      </div>
    );
  }

  const instance = whatsappInstance as EvolutionWhatsAppInstance;

  return (
    <div className="space-y-4">
      {instance && !isConfiguring ? (
        // Instance is configured
        <Card className="border-green-200 bg-green-50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-green-800">WhatsApp Conectado con Evolution API</span>
              </div>
              <Badge variant="secondary" className="bg-green-100 text-green-800">
                {instance.connectionStatus === 'connected' ? 'Conectado' : 
                 instance.connectionStatus === 'connecting' ? 'Conectando' : 'Desconectado'}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-green-600" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-green-800">Instancia:</p>
                  <p className="text-xs text-green-700">{instance.instanceName}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-green-600" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-green-800">Servidor Evolution API:</p>
                  <p className="text-xs text-green-700 break-all">{instance.evolutionApiUrl}</p>
                </div>
              </div>

              {instance.phoneNumber && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-green-600" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-green-800">Número de WhatsApp:</p>
                    <p className="text-xs text-green-700">{instance.phoneNumber}</p>
                  </div>
                </div>
              )}

              {instance.displayName && (
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-green-600" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-green-800">Nombre comercial:</p>
                    <p className="text-xs text-green-700">{instance.displayName}</p>
                  </div>
                </div>
              )}

              {instance.lastConnectionAt && (
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-green-600" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-green-800">Última conexión:</p>
                    <p className="text-xs text-green-700">
                      {new Date(instance.lastConnectionAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {instance.qrCode && (
              <div className="mt-4 p-3 bg-white border border-green-200 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <QrCode className="h-4 w-4 text-green-600" />
                  <span className="text-sm font-medium text-green-800">Código QR para conectar</span>
                </div>
                <div className="flex justify-center">
                  <img 
                    src={`data:image/png;base64,${instance.qrCode}`} 
                    alt="QR Code para WhatsApp"
                    className="max-w-48 h-auto border rounded"
                  />
                </div>
                <p className="text-xs text-center text-green-600 mt-2">
                  Escanea este código QR con WhatsApp para conectar
                </p>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsConfiguring(true)}
                disabled={createInstanceMutation.isPending}
                className="flex-1"
              >
                <Settings className="h-3 w-3 mr-2" />
                Reconfigurar
              </Button>

              <Button
                variant="destructive"
                size="sm"
                onClick={handleDeleteInstance}
                disabled={deleteInstanceMutation.isPending}
              >
                {deleteInstanceMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-2" />
                ) : (
                  <Trash2 className="h-3 w-3 mr-2" />
                )}
                Desconectar
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : !isConfiguring && !isClientView ? (
        // Instance not configured and not in client view - show button to configure
        <Card className="border-orange-200 bg-orange-50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <XCircle className="h-4 w-4 text-orange-600" />
              <span className="text-orange-800">WhatsApp No Configurado</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-orange-700">
              Tu asistente no está conectado con WhatsApp. Configúralo ahora usando Evolution API para que tus usuarios puedan chatear contigo directamente desde WhatsApp.
            </p>

            <Button
              onClick={() => setIsConfiguring(true)}
              className="w-full bg-green-600 hover:bg-green-700 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              Configurar WhatsApp con Evolution API
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Configuration Modal/Form */}
      {(isConfiguring || (isClientView && !instance)) && (
        <Card className="border-blue-200 bg-blue-50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-blue-600" />
                <span className="text-blue-800">Configurar Evolution API</span>
              </div>
              {!isClientView && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsConfiguring(false)}
                  className="text-blue-600 hover:text-blue-800"
                >
                  ✕
                </Button>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isClientView ? (
                // Simplified form for clients
                <>
                  <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                    <h3 className="font-semibold text-blue-800 mb-2">🚀 Configuración Automática</h3>
                    <p className="text-sm text-blue-700 mb-3">
                      Tu WhatsApp se conectará automáticamente a nuestro servidor Evolution API. 
                      Una vez configurado, podrás escanear un código QR para vincular tu número de WhatsApp.
                    </p>
                    <div className="text-xs text-blue-600 bg-blue-100 p-2 rounded">
                      <strong>Servidor:</strong> {import.meta.env.VITE_EVOLUTION_API_URL || 'Configurado'}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="instanceName" className="text-sm font-medium">
                      Nombre de la Instancia
                    </Label>
                    <Input
                      id="instanceName"
                      name="instanceName"
                      value={formData.instanceName}
                      onChange={(e) => handleInputChange('instanceName', e.target.value)}
                      placeholder="mi-empresa-whatsapp"
                      className="bg-white"
                      required
                      aria-describedby="instanceName-help"
                    />
                    <p id="instanceName-help" className="text-xs text-gray-500">
                      Se generó automáticamente basado en tu empresa. Puedes modificarlo si lo deseas.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="displayName" className="text-sm font-medium">
                      Nombre Comercial (Opcional)
                    </Label>
                    <Input
                      id="displayName"
                      name="displayName"
                      value={formData.displayName}
                      onChange={(e) => handleInputChange('displayName', e.target.value)}
                      placeholder={assistant?.client?.name || "Mi Empresa"}
                      className="bg-white"
                      aria-describedby="displayName-help"
                    />
                    <p id="displayName-help" className="text-xs text-gray-500">
                      Nombre que aparecerá en WhatsApp. Si lo dejas vacío, se usará el nombre de tu empresa.
                    </p>
                  </div>
                </>
              ) : (
                // Full technical form for agencies  
                <>
                  <div className="space-y-2">
                    <Label htmlFor="agencyInstanceName" className="text-sm font-medium">
                      Nombre de la Instancia *
                    </Label>
                    <Input
                      id="agencyInstanceName"
                      name="instanceName"
                      value={formData.instanceName}
                      onChange={(e) => handleInputChange('instanceName', e.target.value)}
                      placeholder="mi-empresa-whatsapp"
                      className="bg-white"
                      required
                      aria-describedby="agencyInstanceName-help"
                    />
                    <p id="agencyInstanceName-help" className="text-xs text-gray-500">
                      Identificador único para la instancia de WhatsApp
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="agencyDisplayName" className="text-sm font-medium">
                      Nombre Comercial
                    </Label>
                    <Input
                      id="agencyDisplayName"
                      name="displayName"
                      value={formData.displayName}
                      onChange={(e) => handleInputChange('displayName', e.target.value)}
                      placeholder="Mi Empresa"
                      className="bg-white"
                      aria-describedby="agencyDisplayName-help"
                    />
                    <p id="agencyDisplayName-help" className="text-xs text-gray-500">
                      Nombre que aparecerá en WhatsApp (opcional)
                    </p>
                  </div>

                  <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
                    <p className="text-sm text-yellow-800">
                      <strong>Nota:</strong> La URL del servidor y API Key se configuran desde las variables de entorno del sistema.
                    </p>
                  </div>
                </>
              )}

              <div className="flex gap-2 pt-4">
                {!isClientView && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsConfiguring(false)}
                    disabled={createInstanceMutation.isPending}
                    className="flex-1"
                  >
                    Cancelar
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={createInstanceMutation.isPending}
                  className={`${isClientView ? 'w-full' : 'flex-1'} bg-green-600 hover:bg-green-700`}
                  onClick={(e) => {
                    console.log('🔧 [WhatsApp] Button clicked, isClientView:', isClientView);
                    console.log('🔧 [WhatsApp] Button event:', e);
                    // Let the form handle the submission
                  }}
                >
                  {createInstanceMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <MessageCircle className="h-4 w-4 mr-2" />
                  )}
                  Configurar WhatsApp
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Information about Evolution API */}
      <Alert>
        <ExternalLink className="h-4 w-4" />
        <AlertDescription className="text-xs">
          <strong>Evolution API:</strong> Necesitas un servidor Evolution API ejecutándose para usar esta integración. 
          Puedes instalar Evolution API en tu propio servidor o usar un servicio hospedado. 
          Visita <a href="https://github.com/EvolutionAPI/evolution-api" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">
            GitHub Evolution API
          </a> para más información.
        </AlertDescription>
      </Alert>

      {/* Features included */}
      <div className="bg-green-50 border border-green-200 rounded-lg p-4">
        <div className="flex items-start gap-2">
          <CheckCircle className="h-4 w-4 text-green-600 mt-0.5" />
          <div className="text-xs text-green-800">
            <p className="font-medium mb-2">Funcionalidades incluidas automáticamente:</p>
            <ul className="space-y-1 text-green-700">
              <li>• Buffer de mensajes inteligente (configurado en Ajustes)</li>
              <li>• Respuestas humanizadas (timing natural entre mensajes)</li>
              <li>• Transcripción de audio con OpenAI Whisper</li>
              <li>• Análisis de imágenes con GPT-4o Vision</li>
              <li>• Integración completa con N8N webhooks</li>
              <li>• Control humano en tiempo real desde dashboard</li>
              <li>• Conexión estable y confiable con WhatsApp</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EvolutionWhatsAppIntegration;