import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
  EyeOff,
  Wifi,
  WifiOff,
  RefreshCw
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

const EvolutionWhatsAppIntegration: React.FC<EvolutionWhatsAppIntegrationProps> = ({ 
  assistantId, 
  isClientView = false 
}) => {
  const [isConfiguring, setIsConfiguring] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [pollingQR, setPollingQR] = useState(false);
  const [connectionAttempts, setConnectionAttempts] = useState(0);
  const [lastQRRefresh, setLastQRRefresh] = useState<Date | null>(null);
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
  useEffect(() => {
    if (assistant?.client?.name && !formData.instanceName) {
      const instanceName = assistant.client.name
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .substring(0, 20); // Limitar longitud para evitar problemas
      setFormData(prev => ({
        ...prev,
        instanceName: instanceName
      }));
    }
  }, [assistant, formData.instanceName]);

  // Fetch WhatsApp instance status with intelligent polling
  const { data: whatsappInstance, isLoading: instanceLoading, error: instanceError } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/whatsapp`],
    enabled: !!assistantId,
    retry: (failureCount, error: any) => {
      // Reintentar solo si el error no es 404
      return error?.response?.status !== 404 && failureCount < 3;
    },
    refetchInterval: (query) => {
      const data = query.state.data as EvolutionWhatsAppInstance;

      // Si está conectando y estamos esperando QR, verificar cada 3 segundos
      if (data && data.connectionStatus === 'connecting' && pollingQR) {
        return 3000;
      }

      // Si está conectado, verificar cada 30 segundos
      if (data && data.connectionStatus === 'connected') {
        return 30000;
      }

      // Si hay error, verificar cada 10 segundos por máximo 5 intentos
      if (data && data.connectionStatus === 'error' && connectionAttempts < 5) {
        return 10000;
      }

      return false;
    }
  });

  // Auto-configure mode for client view when no instance exists
  useEffect(() => {
    if (isClientView && !instanceLoading && !whatsappInstance) {
      setIsConfiguring(true);
    }
  }, [isClientView, instanceLoading, whatsappInstance]);

  // Monitor connection status and show notifications
  useEffect(() => {
    const instance = whatsappInstance as EvolutionWhatsAppInstance;
    if (instance && pollingQR) {
      if (instance.connectionStatus === 'connected') {
        setPollingQR(false);
        setConnectionAttempts(0);
        toast({
          title: "🎉 WhatsApp conectado exitosamente",
          description: `Tu número ${instance.phoneNumber || 'WhatsApp'} está ahora conectado y listo para recibir mensajes.`,
        });
      } else if (instance.connectionStatus === 'disconnected' && instance.qrCode) {
        toast({
          title: "📱 Código QR actualizado",
          description: "Escanea el código QR con tu WhatsApp para completar la conexión.",
        });
      } else if (instance.connectionStatus === 'error') {
        setConnectionAttempts(prev => prev + 1);
        if (connectionAttempts >= 3) {
          setPollingQR(false);
          toast({
            title: "❌ Error de conexión persistente",
            description: "Múltiples intentos fallidos. Verifica la configuración de Evolution API.",
            variant: "destructive"
          });
        }
      }
    }
  }, [whatsappInstance, pollingQR, connectionAttempts, toast]);

  // Create/Update WhatsApp instance mutation
  const createInstanceMutation = useMutation({
    mutationFn: async (instanceData: any) => {
      const response = await fetch(`/api/assistants/${assistantId}/whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(instanceData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Error al configurar WhatsApp');
      }

      return response.json();
    },
    onSuccess: (data) => {
      console.log('✅ WhatsApp instance created/updated:', data);
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
      setIsConfiguring(false);
      setFormData({ instanceName: '', displayName: '' });
      setPollingQR(true);
      setConnectionAttempts(0);
      setLastQRRefresh(new Date());

      toast({
        title: "✅ WhatsApp configurado exitosamente",
        description: data.qrCode && !data.qrCode.startsWith('initial-qr') 
          ? "Ahora puedes escanear el código QR para conectar tu número de WhatsApp." 
          : "Configuración creada. El código QR se generará automáticamente en unos segundos."
      });
    },
    onError: (error: any) => {
      console.error('Error creating WhatsApp instance:', error);
      toast({
        title: "❌ Error de configuración",
        description: error.message || "No se pudo configurar WhatsApp. Verifica la configuración de Evolution API.",
        variant: "destructive"
      });
    }
  });

  // Delete WhatsApp instance mutation
  const deleteInstanceMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}/whatsapp`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Error al desconectar WhatsApp');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
      setPollingQR(false);
      setConnectionAttempts(0);
      toast({
        title: "WhatsApp desconectado",
        description: "La integración con WhatsApp ha sido eliminada completamente."
      });
    },
    onError: (error: any) => {
      console.error('Error disconnecting WhatsApp:', error);
      toast({
        title: "Error al desconectar",
        description: error.message || "No se pudo desconectar WhatsApp",
        variant: "destructive"
      });
    }
  });

  // Refresh QR Code mutation with rate limiting
  const refreshQRMutation = useMutation({
    mutationFn: async () => {
      // Rate limiting: no más de 1 refresh cada 10 segundos
      if (lastQRRefresh && Date.now() - lastQRRefresh.getTime() < 10000) {
        throw new Error('Espera 10 segundos antes de refrescar nuevamente el código QR');
      }

      const response = await fetch(`/api/assistants/${assistantId}/whatsapp/qr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Error al refrescar el código QR');
      }

      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
      setPollingQR(true);
      setConnectionAttempts(0);
      setLastQRRefresh(new Date());
      toast({
        title: "🔄 Código QR actualizado",
        description: "Se ha generado un nuevo código QR. Escanéalo con tu WhatsApp para conectar."
      });
    },
    onError: (error: any) => {
      if (error.deleted) {
        queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
        toast({
          title: "🗑️ Configuración eliminada",
          description: "La instancia no existía en Evolution API. Puedes crear una nueva configuración."
        });
      } else {
        toast({
          title: "❌ Error al refrescar QR",
          description: error.message || "No se pudo refrescar el código QR.",
          variant: "destructive"
        });
      }
    }
  });

  // Handle form submission with validation
  const handleSubmit = () => {
    console.log('🚀 WhatsApp configuration form submitted:', { formData, assistantId });

    // Validación mejorada
    if (!formData.instanceName.trim()) {
      toast({
        title: "Campos requeridos",
        description: "Por favor ingresa el nombre de la instancia.",
        variant: "destructive"
      });
      return;
    }

    // Validar formato del nombre de instancia
    const instanceNameRegex = /^[a-z0-9-]+$/;
    const trimmedName = formData.instanceName.trim();
    if (!instanceNameRegex.test(trimmedName) || trimmedName.length < 3) {
      toast({
        title: "Formato inválido",
        description: "El nombre de instancia debe tener al menos 3 caracteres y solo puede contener letras minúsculas, números y guiones.",
        variant: "destructive"
      });
      return;
    }

    const instanceData = {
      instanceName: formData.instanceName.trim(),
      evolutionApiUrl: 'https://personal-evolution-api.rcwlba.easypanel.host',
      displayName: formData.displayName.trim() || assistant?.client?.name || formData.instanceName.trim(),
      connectionStatus: "connecting",
      webhookUrl: `${window.location.origin}/api/webhook/whatsapp/${assistantId}`,
      webhookToken: crypto.randomUUID()
    };

    console.log('Submitting optimized WhatsApp configuration:', instanceData);
    createInstanceMutation.mutate(instanceData);
  };

  // Handle form input changes with real-time validation
  const handleInputChange = (field: string, value: string) => {
    if (field === 'instanceName') {
      // Auto-format instance name
      value = value.toLowerCase().replace(/[^a-z0-9-]/g, '').substring(0, 20);
    }
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Handle instance deletion with confirmation
  const handleDeleteInstance = () => {
    if (window.confirm('¿Estás seguro de que quieres desconectar WhatsApp? Esto eliminará toda la configuración y desconectará tu número.')) {
      deleteInstanceMutation.mutate();
    }
  };

  // Calculate QR code freshness
  const getQRFreshness = () => {
    if (!lastQRRefresh) return null;
    const minutesAgo = Math.floor((Date.now() - lastQRRefresh.getTime()) / 60000);
    return minutesAgo;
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
        <Card className="border-green-200 bg-green-50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                {instance.connectionStatus === 'connected' ? (
                  <Wifi className="h-4 w-4 text-green-600" />
                ) : (
                  <WifiOff className="h-4 w-4 text-orange-600" />
                )}
                <span className="text-green-800">WhatsApp Evolution API</span>
              </div>
              <Badge variant="secondary" className={`${
                instance.connectionStatus === 'connected' 
                  ? 'bg-green-100 text-green-800' 
                  : instance.connectionStatus === 'connecting'
                  ? 'bg-yellow-100 text-yellow-800'
                  : 'bg-red-100 text-red-800'
              }`}>
                {instance.connectionStatus === 'connected' ? '🟢 Conectado' : 
                 instance.connectionStatus === 'connecting' ? '🟡 Conectando' : 
                 '🔴 Desconectado'}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-green-600" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-green-800">Instancia:</p>
                  <p className="text-xs text-green-700 font-mono bg-green-100 px-2 py-1 rounded">
                    {instance.instanceName}
                  </p>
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
                    <p className="text-xs text-green-700 font-mono bg-green-100 px-2 py-1 rounded">
                      {instance.phoneNumber}
                    </p>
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
                      {new Date(instance.lastConnectionAt).toLocaleString('es-ES')}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* QR Code Section - Optimizado */}
            {instance.qrCode && instance.connectionStatus !== 'connected' && (
              <div className="mt-4 p-4 bg-white border-2 border-green-200 rounded-lg">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium text-green-800">Código QR para conectar</span>
                    {getQRFreshness() !== null && (
                      <span className="text-xs text-gray-500">
                        (Generado hace {getQRFreshness()} min)
                      </span>
                    )}
                  </div>
                  <Button 
                    size="sm" 
                    variant="outline"
                    onClick={() => refreshQRMutation.mutate()}
                    disabled={refreshQRMutation.isPending || (lastQRRefresh && Date.now() - lastQRRefresh.getTime() < 10000)}
                    className="text-xs"
                  >
                    {refreshQRMutation.isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    ) : (
                      <RefreshCw className="h-3 w-3 mr-1" />
                    )}
                    Refrescar
                  </Button>
                </div>

                <div className="flex justify-center mb-3">
                  {instance.qrCode && instance.qrCode.startsWith('data:image') ? (
                    <img 
                      src={instance.qrCode} 
                      alt="QR Code para WhatsApp"
                      className="w-64 h-64 border-2 border-gray-200 rounded-lg shadow-sm"
                    />
                  ) : instance.qrCode && !instance.qrCode.startsWith('initial-qr') ? (
                    <img 
                      src={`data:image/png;base64,${instance.qrCode}`} 
                      alt="QR Code para WhatsApp"
                      className="w-64 h-64 border-2 border-gray-200 rounded-lg shadow-sm"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-300 rounded-lg w-64 h-64">
                      <QrCode className="h-16 w-16 text-gray-400 mb-2" />
                      <p className="text-sm text-gray-500 text-center">Generando código QR...</p>
                      <p className="text-xs text-gray-400 mt-1 text-center">Esto puede tomar unos segundos</p>
                    </div>
                  )}
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <p className="text-xs text-blue-800 font-medium mb-1">📱 Instrucciones:</p>
                  <ol className="text-xs text-blue-700 space-y-1">
                    <li>1. Abre WhatsApp en tu teléfono</li>
                    <li>2. Ve a Configuración → Dispositivos vinculados</li>
                    <li>3. Toca "Vincular un dispositivo"</li>
                    <li>4. Escanea este código QR</li>
                  </ol>
                </div>

                {pollingQR && (
                  <div className="flex items-center justify-center gap-2 mt-3 text-xs text-green-600 bg-green-50 py-2 rounded">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Esperando conexión de WhatsApp...
                  </div>
                )}
              </div>
            )}

            {/* Success State */}
            {instance.connectionStatus === 'connected' && (
              <div className="mt-4 p-4 bg-green-100 border-2 border-green-300 rounded-lg">
                <div className="flex items-center gap-2 text-green-800 mb-2">
                  <CheckCircle className="h-5 w-5" />
                  <span className="text-sm font-medium">🎉 WhatsApp conectado exitosamente</span>
                </div>
                <p className="text-xs text-green-700 mb-2">
                  Tu número está conectado y listo para recibir mensajes. Las conversaciones aparecerán automáticamente en tu Panel de Conversaciones.
                </p>
                <div className="bg-green-200 rounded p-2">
                  <p className="text-xs text-green-800">
                    <strong>Próximos pasos:</strong> Ya puedes recibir mensajes de WhatsApp. 
                    Los clientes pueden escribirte directamente y el asistente responderá automáticamente.
                  </p>
                </div>
              </div>
            )}

            {/* Error States */}
            {(instance.connectionStatus === 'connecting' || instance.connectionStatus === 'error') && !instance.qrCode && (
              <div className="mt-4 p-4 bg-yellow-100 border-2 border-yellow-300 rounded-lg">
                <div className="flex items-center gap-2 text-yellow-800 mb-2">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-sm font-medium">
                    {instance.connectionStatus === 'error' ? '⚠️ Error de conexión' : '⏳ Inicializando...'}
                  </span>
                </div>
                <p className="text-xs text-yellow-700 mb-3">
                  {instance.connectionStatus === 'error' 
                    ? 'Hay un problema con la conexión a Evolution API. Esto puede deberse a configuración del servidor o problemas de red.'
                    : 'Configurando la instancia en Evolution API. El código QR aparecerá automáticamente cuando esté listo.'
                  }
                </p>
                <Button 
                  size="sm" 
                  variant="outline"
                  onClick={() => refreshQRMutation.mutate()}
                  disabled={refreshQRMutation.isPending}
                  className="text-xs"
                >
                  {refreshQRMutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                  ) : (
                    <RefreshCw className="h-3 w-3 mr-1" />
                  )}
                  {instance.connectionStatus === 'error' ? 'Reintentar' : 'Obtener código QR'}
                </Button>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-2 border-t border-green-200">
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
      ) : null}

      {/* Configuration Form - Optimizado */}
      {(isConfiguring || isClientView) && (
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
            <div className="space-y-4">
              {/* Info Banner */}
              <div className="bg-blue-100 border border-blue-200 rounded-lg p-4">
                <h3 className="font-semibold text-blue-800 mb-2">🚀 Configuración Optimizada</h3>
                <p className="text-sm text-blue-700 mb-3">
                  Tu WhatsApp se conectará automáticamente a nuestro servidor Evolution API optimizado. 
                  La configuración es completamente automática y segura.
                </p>
                <div className="text-xs text-blue-600 bg-blue-50 p-3 rounded border">
                  <div className="grid grid-cols-1 gap-1">
                    <div><strong>Servidor:</strong> https://personal-evolution-api.rcwlba.easypanel.host</div>
                    <div><strong>Tiempo de conexión:</strong> ~10-30 segundos</div>
                    <div><strong>Webhook:</strong> Configurado automáticamente</div>
                    <div><strong>Seguridad:</strong> Conexión encriptada SSL</div>
                  </div>
                </div>
              </div>

              {/* Instance Name Field */}
              <div className="space-y-2">
                <Label htmlFor="instanceName" className="text-sm font-medium flex items-center gap-2">
                  <Server className="h-3 w-3" />
                  Nombre de la Instancia *
                </Label>
                <Input
                  id="instanceName"
                  name="instanceName"
                  value={formData.instanceName}
                  onChange={(e) => handleInputChange('instanceName', e.target.value)}
                  placeholder="mi-empresa-whatsapp"
                  className="bg-white font-mono"
                  required
                  aria-describedby="instanceName-help"
                />
                <div className="text-xs text-gray-500 bg-gray-50 p-2 rounded">
                  <p className="flex items-start gap-1">
                    <span className="text-blue-600">💡</span>
                    <span>
                      Se generó automáticamente basado en tu empresa. 
                      Solo letras minúsculas, números y guiones. Máximo 20 caracteres.
                    </span>
                  </p>
                </div>
              </div>

              {/* Display Name Field */}
              <div className="space-y-2">
                <Label htmlFor="displayName" className="text-sm font-medium flex items-center gap-2">
                  <Smartphone className="h-3 w-3" />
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
                <p className="text-xs text-gray-500">
                  Nombre que aparecerá en WhatsApp. Si lo dejas vacío, se usará el nombre de tu empresa.
                </p>
              </div>

              {/* Features Highlight */}
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 className="text-sm font-medium text-green-800 mb-2">
                  ✨ Funcionalidades incluidas automáticamente:
                </h4>
                <div className="grid grid-cols-1 gap-1 text-xs text-green-700">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3" />
                    <span>Buffer de mensajes inteligente</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3" />
                    <span>Respuestas humanizadas con timing natural</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3" />
                    <span>Transcripción de audio con IA</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3" />
                    <span>Análisis de imágenes automático</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3" />
                    <span>Control humano en tiempo real</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3" />
                    <span>Integración completa con webhooks</span>
                  </div>
                </div>
              </div>

              {/* Submit Button */}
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
                  type="button"
                  disabled={createInstanceMutation.isPending || !formData.instanceName?.trim()}
                  className={`${isClientView ? 'w-full' : 'flex-1'} bg-green-600 hover:bg-green-700 disabled:opacity-50`}
                  onClick={handleSubmit}
                >
                  {createInstanceMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Configurando...
                    </>
                  ) : (
                    <>
                      <MessageCircle className="h-4 w-4 mr-2" />
                      Configurar WhatsApp
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Evolution API Information */}
      <Alert className="border-blue-200 bg-blue-50">
        <ExternalLink className="h-4 w-4" />
        <AlertDescription className="text-xs">
          <div className="space-y-2">
            <p className="font-medium text-blue-800">
              Acerca de Evolution API:
            </p>
            <p className="text-blue-700">
              Evolution API es una solución open source robusta y confiable para integrar WhatsApp con aplicaciones. 
              Nuestra configuración está optimizada para máximo rendimiento y estabilidad.
            </p>
            <div className="flex items-center gap-2 text-blue-600">
              <span>📚</span>
              <a 
                href="https://github.com/EvolutionAPI/evolution-api" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="underline hover:text-blue-800"
              >
                Documentación de Evolution API
              </a>
            </div>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
};

export default EvolutionWhatsAppIntegration;