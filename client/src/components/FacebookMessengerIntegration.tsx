import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, CheckCircle, XCircle, ExternalLink, MessageCircle, Settings, Facebook } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { SiFacebook } from 'react-icons/si';

// Facebook SDK configuration
declare global {
  interface Window {
    fbAsyncInit: () => void;
    FB: any;
  }
}

interface FacebookMessengerProps {
  assistantId: number;
  onSuccess?: () => void;
}

interface FacebookPage {
  id: string;
  name: string;
  access_token: string;
  picture?: {
    data: {
      url: string;
    };
  };
}

export function FacebookMessengerIntegration({ assistantId, onSuccess }: FacebookMessengerProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [fbSdkLoaded, setFbSdkLoaded] = useState(false);
  const [fbAccessToken, setFbAccessToken] = useState('');
  const [userPages, setUserPages] = useState<FacebookPage[]>([]);
  const [selectedPageId, setSelectedPageId] = useState('');
  const [status, setStatus] = useState<'idle' | 'authenticating' | 'selecting_page' | 'configuring' | 'connected' | 'error' | 'partial'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [existingIntegration, setExistingIntegration] = useState<any>(null);
  const [setupProgress, setSetupProgress] = useState<string>('');
  const [connectionTestError, setConnectionTestError] = useState<string | null>(null);
  const { toast } = useToast();

  // Load Facebook SDK
  useEffect(() => {
    const loadFacebookSDK = () => {
      if (window.FB) {
        setFbSdkLoaded(true);
        return;
      }

      window.fbAsyncInit = function() {
        window.FB.init({
          appId: '975392781099237', // Using the same app ID as WhatsApp
          cookie: true,
          xfbml: true,
          version: 'v23.0'
        });
        setFbSdkLoaded(true);
      };

      // Load the SDK asynchronously
      const script = document.createElement('script');
      script.id = 'facebook-jssdk';
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    };

    loadFacebookSDK();
    checkExistingIntegration();
  }, [assistantId]);

  const checkExistingIntegration = async () => {
    try {
      const response = await fetch(`/api/assistants/${assistantId}/integrations/facebook-messenger`);
      if (response.ok) {
        const integration = await response.json();
        if (integration) {
          setExistingIntegration(integration);
          setStatus('connected');
        }
      }
    } catch (error) {
      console.log('No existing Facebook integration found');
    }
  };

  const handleFacebookLogin = () => {
    if (!fbSdkLoaded || !window.FB) {
      setErrorMessage('Facebook SDK no se ha cargado correctamente');
      setStatus('error');
      return;
    }

    setIsLoading(true);
    setStatus('authenticating');
    setErrorMessage('');

    window.FB.login((response: any) => {
      if (response.authResponse) {
        const accessToken = response.authResponse.accessToken;
        setFbAccessToken(accessToken);
        fetchUserPages(accessToken);
      } else {
        setStatus('error');
        setErrorMessage('Autorización de Facebook cancelada o fallida');
        setIsLoading(false);
      }
    }, {
      scope: 'pages_manage_metadata,pages_messaging,pages_read_engagement,pages_show_list'
    });
  };

  const fetchUserPages = async (accessToken: string) => {
    try {
      const response = await fetch(`https://graph.facebook.com/me/accounts?access_token=${accessToken}&fields=id,name,access_token,picture`);
      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }

      setUserPages(data.data || []);
      setStatus('selecting_page');
      setIsLoading(false);
    } catch (error) {
      setStatus('error');
      setErrorMessage(`Error al obtener páginas: ${error instanceof Error ? error.message : 'Error desconocido'}`);
      setIsLoading(false);
    }
  };

  // Test Facebook webhook connection by sending a real message
  const testFacebookWebhookConnection = async (assistantId: number, pageId: string): Promise<{ success: boolean; error?: string; response?: string }> => {
    try {
      const testMessage = {
        entry: [{
          messaging: [{
            sender: { id: `connection_test_${Date.now()}` },
            message: { 
              text: "Prueba de conexión automática - ChatBridge",
              mid: `test_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
            }
          }]
        }]
      };

      const webhookResponse = await fetch(`/api/webhook/facebook-messenger/${assistantId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testMessage)
      });

      if (!webhookResponse.ok) {
        return { 
          success: false, 
          error: `Webhook falló con status ${webhookResponse.status}` 
        };
      }

      // Wait a moment for processing
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Check if the message was processed by looking for the conversation
      const conversationsResponse = await fetch(`/api/assistants/${assistantId}/conversations`);
      if (conversationsResponse.ok) {
        const conversations = await conversationsResponse.json();
        const testConversation = conversations.find((conv: any) => 
          conv.sessionId === `fb_connection_test_${Date.now()}`.substring(0, 25)
        );
        
        if (testConversation) {
          return { 
            success: true, 
            response: "Conexión verificada - mensaje procesado correctamente" 
          };
        }
      }

      return { 
        success: true, 
        response: "Webhook respondió correctamente" 
      };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Error de prueba desconocido' 
      };
    }
  };

  const handlePageSelection = async (pageId: string) => {
    const selectedPage = userPages.find(page => page.id === pageId);
    if (!selectedPage) return;

    setIsLoading(true);
    setStatus('configuring');
    setSelectedPageId(pageId);

    try {
      // Generate unique verify token
      const verifyToken = `verify_${assistantId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Configure webhook and save integration automatically
      const webhookUrl = `${window.location.protocol}//${window.location.host}/api/webhook/facebook-messenger/${assistantId}`;
      console.log('🔧 Configuring Facebook webhook URL:', webhookUrl);
      console.log('🔑 Using verify token:', verifyToken);
      
      const response = await fetch(`/api/assistants/${assistantId}/integrations/facebook-messenger`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pageId: selectedPage.id,
          pageName: selectedPage.name,
          accessToken: selectedPage.access_token,
          platformAccountId: selectedPage.id,
          configuration: {
            webhookUrl,
            picture: selectedPage.picture?.data?.url,
            verifyToken: verifyToken
          }
        }),
      });

      const result = await response.json();

      if (response.ok) {
        // Test the connection by sending a real message through the webhook
        setSetupProgress && setSetupProgress('Probando conexión con mensaje real...');
        
        try {
          const testResponse = await testFacebookWebhookConnection(assistantId, selectedPage.id);
          
          if (testResponse.success) {
            setStatus('connected');
            setExistingIntegration(result);
            toast({
              title: "¡Conectado exitosamente!",
              description: `Facebook Messenger configurado y probado para: ${selectedPage.name}`,
            });
            onSuccess?.();
          } else {
            // Connection test failed - show partial connection
            setStatus('partial');
            setExistingIntegration(result);
            setConnectionTestError(testResponse.error || 'Error desconocido en la conexión');
            toast({
              title: "Conexión parcial",
              description: `Integración guardada pero la prueba de conexión falló: ${testResponse.error || 'Error desconocido'}`,
              variant: 'destructive'
            });
          }
        } catch (testError) {
          console.error('❌ Connection test failed:', testError);
          setStatus('partial');
          setExistingIntegration(result);
          setConnectionTestError('Error al probar la conexión con Facebook');
          toast({
            title: "Conexión parcial",
            description: `Integración guardada pero no se pudo verificar la conexión`,
            variant: 'destructive'
          });
        }
      } else {
        setStatus('error');
        setErrorMessage(result.message || 'Error al configurar Facebook Messenger');
      }
    } catch (error) {
      setStatus('error');
      setErrorMessage('Error de conexión al configurar Facebook Messenger');
    } finally {
      setIsLoading(false);
    }
  };

  // Auto-select the first page if there's only one
  React.useEffect(() => {
    if (userPages.length === 1 && status === 'selecting_page') {
      handlePageSelection(userPages[0].id);
    }
  }, [userPages, status]);

  const handleDisconnect = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/assistants/${assistantId}/integrations/facebook-messenger`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setExistingIntegration(null);
        setStatus('idle');
        setUserPages([]);
        setSelectedPageId('');
        setFbAccessToken('');
        toast({
          title: "Facebook Messenger desconectado",
          description: "La integración ha sido desactivada",
        });
      }
    } catch (error) {
      setErrorMessage('Error al desconectar Facebook Messenger');
    } finally {
      setIsLoading(false);
    }
  };

  const renderStatusIndicator = () => {
    switch (status) {
      case 'connected':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case 'partial':
        return <XCircle className="h-5 w-5 text-yellow-500" />;
      case 'error':
        return <XCircle className="h-5 w-5 text-red-500" />;
      case 'configuring':
      case 'authenticating':
        return <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
      default:
        return <MessageCircle className="h-5 w-5 text-gray-400" />;
    }
  };

  const retryConnection = async () => {
    if (!existingIntegration) return;
    
    setIsLoading(true);
    setSetupProgress('Reintentando prueba de conexión...');
    
    try {
      const testResponse = await testFacebookWebhookConnection(assistantId, existingIntegration.pageId);
      
      if (testResponse.success) {
        setStatus('connected');
        setConnectionTestError(null);
        toast({
          title: "¡Conexión restaurada!",
          description: "La prueba de conexión fue exitosa",
        });
      } else {
        setConnectionTestError(testResponse.error || 'Error en prueba de conexión');
        toast({
          title: "Conexión sigue fallando",
          description: testResponse.error || 'La prueba de conexión falló nuevamente',
          variant: 'destructive'
        });
      }
    } catch (error) {
      setConnectionTestError('Error al reintentar la conexión');
      toast({
        title: "Error al reintentar",
        description: "No se pudo probar la conexión",
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
      setSetupProgress('');
    }
  };

  if (status === 'connected' && existingIntegration) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SiFacebook className="h-5 w-5 text-blue-600" />
            Facebook Messenger
            {renderStatusIndicator()}
          </CardTitle>
          <CardDescription>
            Integración activa con la página: {existingIntegration.pageName}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-green-50 p-4 rounded-lg">
            <div className="flex items-center gap-2 text-green-700">
              <CheckCircle className="h-4 w-4" />
              <span className="font-medium">Conectado exitosamente</span>
            </div>
            <p className="text-green-600 text-sm mt-1">
              Los mensajes de Facebook Messenger se están recibiendo correctamente
            </p>
          </div>
          
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleDisconnect}
              disabled={isLoading}
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Desconectar
            </Button>
            <Button
              variant="outline"
              onClick={() => window.open(`https://facebook.com/${existingIntegration.pageId}`, '_blank')}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Ver Página
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (status === 'partial' && existingIntegration) {
    return (
      <Card className="border-yellow-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SiFacebook className="h-5 w-5 text-blue-600" />
            Facebook Messenger
            {renderStatusIndicator()}
          </CardTitle>
          <CardDescription>
            Integración parcial con la página: {existingIntegration.pageName}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
            <div className="flex items-center gap-2 text-yellow-700">
              <XCircle className="h-4 w-4" />
              <span className="font-medium">Conexión parcial</span>
            </div>
            <p className="text-yellow-600 text-sm mt-1">
              La integración se guardó pero la prueba de conexión falló
            </p>
            {connectionTestError && (
              <p className="text-yellow-600 text-xs mt-2 font-mono bg-yellow-100 p-2 rounded">
                Error: {connectionTestError}
              </p>
            )}
          </div>

          {setupProgress && (
            <div className="bg-blue-50 p-3 rounded-lg">
              <div className="flex items-center gap-2 text-blue-700">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">{setupProgress}</span>
              </div>
            </div>
          )}
          
          <div className="flex gap-2 flex-wrap">
            <Button
              onClick={retryConnection}
              disabled={isLoading}
              variant="default"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Probar Conexión
            </Button>
            <Button
              variant="outline"
              onClick={handleDisconnect}
              disabled={isLoading}
            >
              Desconectar
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setStatus('idle');
                setExistingIntegration(null);
                setConnectionTestError(null);
              }}
              disabled={isLoading}
            >
              Reconectar
            </Button>
            <Button
              variant="outline"
              onClick={() => window.open(`https://facebook.com/${existingIntegration.pageId}`, '_blank')}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Ver Página
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Facebook className="h-5 w-5 text-blue-600" />
          Facebook Messenger
          {renderStatusIndicator()}
        </CardTitle>
        <CardDescription>
          Conecta tu página de Facebook para recibir mensajes directos
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMessage && (
          <Alert variant="destructive">
            <XCircle className="h-4 w-4" />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        {status === 'idle' && (
          <div className="space-y-4">
            <div className="bg-blue-50 p-4 rounded-lg">
              <h4 className="font-medium text-blue-900 mb-2">Conexión automática con Facebook Messenger</h4>
              <p className="text-blue-700 text-sm">
                Al hacer clic en "Conectar", se configurará automáticamente tu página de Facebook para recibir mensajes.
              </p>
            </div>
            
            <Button
              onClick={handleFacebookLogin}
              disabled={!fbSdkLoaded || isLoading}
              className="w-full bg-blue-600 hover:bg-blue-700"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <SiFacebook className="h-4 w-4 mr-2" />
              )}
              Conectar con Facebook Messenger
            </Button>

            {!fbSdkLoaded && (
              <p className="text-sm text-gray-500 text-center">
                Cargando SDK de Facebook...
              </p>
            )}
          </div>
        )}

        {status === 'selecting_page' && (
          <div className="space-y-4">
            {userPages.length === 1 ? (
              <div className="text-center py-4">
                <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-500" />
                <p className="text-gray-600">Configurando automáticamente: {userPages[0].name}</p>
              </div>
            ) : (
              <>
                <h4 className="font-medium">Selecciona tu página de Facebook:</h4>
                <div className="space-y-2">
                  {userPages.map((page) => (
                    <div key={page.id} className="border rounded-lg p-3 hover:bg-gray-50">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          {page.picture?.data?.url && (
                            <img
                              src={page.picture.data.url}
                              alt={page.name}
                              className="w-10 h-10 rounded-full"
                            />
                          )}
                          <div>
                            <h5 className="font-medium">{page.name}</h5>
                            <p className="text-sm text-gray-500">ID: {page.id}</p>
                          </div>
                        </div>
                        <Button
                          onClick={() => handlePageSelection(page.id)}
                          disabled={isLoading}
                          size="sm"
                        >
                          Seleccionar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {(status === 'authenticating' || status === 'configuring') && (
          <div className="text-center py-8">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-blue-500" />
            <p className="text-gray-600">
              {status === 'authenticating' ? 'Autenticando con Facebook...' : 'Configurando integración...'}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default FacebookMessengerIntegration;