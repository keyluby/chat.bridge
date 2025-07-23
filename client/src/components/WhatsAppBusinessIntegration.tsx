import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
  Globe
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

interface WhatsAppBusinessIntegrationProps {
  assistantId?: number;
}

// Load Facebook SDK
const loadFacebookSDK = () => {
  return new Promise((resolve) => {
    if (window.FB) {
      resolve(window.FB);
      return;
    }

    window.fbAsyncInit = function() {
      window.FB.init({
        appId: process.env.VITE_META_APP_ID || '12345', // Replace with actual app ID from environment
        autoLogAppEvents: true,
        xfbml: true,
        version: 'v18.0'
      });
      resolve(window.FB);
    };

    // Load SDK script
    if (!document.getElementById('facebook-jssdk')) {
      const script = document.createElement('script');
      script.id = 'facebook-jssdk';
      script.async = true;
      script.defer = true;
      script.crossOrigin = 'anonymous';
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      document.head.appendChild(script);
    }
  });
};

const WhatsAppBusinessIntegration: React.FC<WhatsAppBusinessIntegrationProps> = ({ assistantId }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Load Facebook SDK on component mount
  useEffect(() => {
    loadFacebookSDK().then(() => {
      setSdkReady(true);
    });

    // Listen for WhatsApp Embedded Signup messages
    const handleMessage = (event: MessageEvent) => {
      if (!event.origin.endsWith('facebook.com')) return;
      
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'WA_EMBEDDED_SIGNUP') {
          console.log('WhatsApp Embedded Signup message:', data);
          handleEmbeddedSignupComplete(data);
        }
      } catch (error) {
        console.log('WhatsApp message event:', event.data);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Fetch WhatsApp account status
  const { data: whatsappAccount, isLoading: accountLoading } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/whatsapp`],
    enabled: !!assistantId,
  });

  // Create/Update WhatsApp account mutation
  const createAccountMutation = useMutation({
    mutationFn: (accountData: any) => 
      apiRequest(`/api/assistants/${assistantId}/whatsapp`, {
        method: 'POST',
        body: JSON.stringify(accountData),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
      toast({
        title: "WhatsApp Business configurado",
        description: "Tu asistente ahora está conectado con WhatsApp Business."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error de configuración",
        description: error.message || "No se pudo configurar WhatsApp Business",
        variant: "destructive"
      });
    }
  });

  // Delete WhatsApp account mutation
  const deleteAccountMutation = useMutation({
    mutationFn: () => 
      apiRequest(`/api/assistants/${assistantId}/whatsapp`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/whatsapp`] });
      toast({
        title: "WhatsApp Business desconectado",
        description: "La integración con WhatsApp Business ha sido eliminada."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error al desconectar",
        description: error.message || "No se pudo desconectar WhatsApp Business",
        variant: "destructive"
      });
    }
  });

  // Handle Embedded Signup completion
  const handleEmbeddedSignupComplete = async (signupData: any) => {
    try {
      setIsLoading(true);
      
      // Process the signup data received from META
      const accountData = {
        wabaId: signupData.waba_id,
        businessPhoneNumberId: signupData.phone_number_id,
        phoneNumber: signupData.phone_number,
        displayName: signupData.display_name,
        businessToken: signupData.access_token,
        metaAppId: process.env.VITE_META_APP_ID,
        metaConfigurationId: process.env.VITE_META_CONFIGURATION_ID
      };

      await createAccountMutation.mutateAsync(accountData);
    } catch (error) {
      console.error('Error processing WhatsApp signup:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Launch WhatsApp Embedded Signup
  const launchWhatsAppSignup = () => {
    if (!sdkReady || !window.FB) {
      toast({
        title: "SDK no disponible",
        description: "Facebook SDK no está listo. Intenta de nuevo en un momento.",
        variant: "destructive"
      });
      return;
    }

    setIsLoading(true);

    const fbLoginCallback = (response: any) => {
      setIsLoading(false);
      
      if (response.authResponse) {
        const code = response.authResponse.code;
        console.log('WhatsApp signup code:', code);
        
        // In a real implementation, you'd send this code to your backend
        // to exchange for a business token and complete the setup
        handleEmbeddedSignupComplete({
          waba_id: 'demo_waba_' + Date.now(),
          phone_number_id: 'demo_phone_' + Date.now(),
          phone_number: '+1234567890',
          display_name: 'Demo Business',
          access_token: 'demo_token_' + Date.now()
        });
      } else {
        console.log('WhatsApp signup response:', response);
        toast({
          title: "Configuración cancelada",
          description: "El proceso de configuración fue cancelado.",
          variant: "destructive"
        });
      }
    };

    window.FB.login(fbLoginCallback, {
      config_id: process.env.VITE_META_CONFIGURATION_ID || 'your_config_id', // Replace with actual config ID
      response_type: 'code',
      override_default_response_type: true,
      extras: {
        setup: {},
        featureType: 'WhatsApp',
        sessionInfoVersion: '3',
      }
    });
  };

  // Handle account deletion
  const handleDeleteAccount = () => {
    if (window.confirm('¿Estás seguro de que quieres desconectar WhatsApp Business? Esto eliminará toda la configuración.')) {
      deleteAccountMutation.mutate();
    }
  };

  if (!assistantId) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          Selecciona un asistente para configurar WhatsApp Business.
        </AlertDescription>
      </Alert>
    );
  }

  if (accountLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="ml-2 text-sm text-gray-600">Verificando configuración...</span>
      </div>
    );
  }

  const account = whatsappAccount as WhatsAppAccount;

  return (
    <div className="space-y-4">
      {account ? (
        // Account is configured
        <Card className="border-green-200 bg-green-50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-green-800">WhatsApp Business Conectado</span>
              </div>
              <Badge variant="secondary" className="bg-green-100 text-green-800">
                {account.status === 'active' ? 'Activo' : 'Inactivo'}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-green-600" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-green-800">Número de teléfono:</p>
                  <p className="text-xs text-green-700">{account.phoneNumber}</p>
                </div>
              </div>
              
              {account.displayName && (
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-green-600" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-green-800">Nombre comercial:</p>
                    <p className="text-xs text-green-700">{account.displayName}</p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-green-600" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-green-800">Estado de verificación:</p>
                  <p className="text-xs text-green-700">
                    {account.verificationStatus === 'verified' ? 'Verificado' : 'Pendiente'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={launchWhatsAppSignup}
                disabled={isLoading || createAccountMutation.isPending}
                className="flex-1"
              >
                {(isLoading || createAccountMutation.isPending) ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-2" />
                ) : (
                  <Settings className="h-3 w-3 mr-2" />
                )}
                Reconfigurar
              </Button>
              
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDeleteAccount}
                disabled={deleteAccountMutation.isPending}
              >
                {deleteAccountMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-2" />
                ) : (
                  <Trash2 className="h-3 w-3 mr-2" />
                )}
                Desconectar
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        // Account not configured
        <Card className="border-orange-200 bg-orange-50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <XCircle className="h-4 w-4 text-orange-600" />
              <span className="text-orange-800">WhatsApp Business No Configurado</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-orange-700">
              Tu asistente no está conectado con WhatsApp Business. Configuralo ahora para que tus usuarios puedan chatear contigo directamente desde WhatsApp.
            </p>
            
            <div className="flex flex-col gap-3">
              <Button
                onClick={launchWhatsAppSignup}
                disabled={!sdkReady || isLoading || createAccountMutation.isPending}
                className="bg-green-600 hover:bg-green-700 text-white"
              >
                {(isLoading || createAccountMutation.isPending) ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <MessageCircle className="h-4 w-4 mr-2" />
                )}
                Configurar WhatsApp Business
              </Button>
              
              <div className="flex items-center gap-2 text-xs text-orange-600">
                <ExternalLink className="h-3 w-3" />
                <span>Se abrirá una ventana de META para completar la configuración</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Development note */}
      {process.env.NODE_ENV === 'development' && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="text-xs">
            <strong>Modo desarrollo:</strong> Para producción, configura las variables de entorno VITE_META_APP_ID y VITE_META_CONFIGURATION_ID con los valores reales de tu aplicación de META.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
};

export default WhatsAppBusinessIntegration;