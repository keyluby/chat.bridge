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
  const [status, setStatus] = useState<'idle' | 'authenticating' | 'selecting_page' | 'configuring' | 'connected' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [existingIntegration, setExistingIntegration] = useState<any>(null);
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
    // Manual token input approach to avoid domain issues
    setStatus('authenticating');
    setErrorMessage('');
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

  const handlePageSelection = async (pageId: string) => {
    const selectedPage = userPages.find(page => page.id === pageId);
    if (!selectedPage) return;

    setIsLoading(true);
    setStatus('configuring');
    setSelectedPageId(pageId);

    try {
      // Configure webhook and save integration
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
            webhookUrl: `${window.location.origin}/api/webhook/facebook-messenger/${assistantId}`,
            picture: selectedPage.picture?.data?.url
          }
        }),
      });

      const result = await response.json();

      if (response.ok) {
        setStatus('connected');
        setExistingIntegration(result);
        toast({
          title: "Facebook Messenger configurado",
          description: `Integración activa para la página: ${selectedPage.name}`,
        });
        onSuccess?.();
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
      case 'error':
        return <XCircle className="h-5 w-5 text-red-500" />;
      case 'configuring':
      case 'authenticating':
        return <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
      default:
        return <MessageCircle className="h-5 w-5 text-gray-400" />;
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
            <Alert>
              <AlertDescription>
                <div className="space-y-3">
                  <p className="font-medium">Configuración Manual de Facebook Messenger</p>
                  <p className="text-sm text-gray-600">
                    Para configurar la integración, obtén manualmente los siguientes datos desde Facebook Developers:
                  </p>
                  <ol className="text-sm space-y-1 list-decimal list-inside text-gray-600">
                    <li>Ve a <a href="https://developers.facebook.com/apps/" target="_blank" className="text-blue-600 underline">Facebook Developers</a></li>
                    <li>Crea o selecciona tu aplicación</li>
                    <li>Ve a "Productos" → "Messenger" → "Configuración"</li>
                    <li>Agrega tu página de Facebook</li>
                    <li>Copia el "Token de acceso de página"</li>
                  </ol>
                </div>
              </AlertDescription>
            </Alert>
            
            <div className="space-y-3">
              <Label htmlFor="pageAccessToken">Token de Acceso de Página de Facebook</Label>
              <Input
                id="pageAccessToken"
                type="text"
                placeholder="Pega aquí tu token de acceso de página"
                value={fbAccessToken}
                onChange={(e) => setFbAccessToken(e.target.value)}
                className="font-mono text-sm"
              />
              <Button 
                onClick={() => {
                  if (!fbAccessToken.trim()) {
                    setErrorMessage('Por favor, ingresa el token de acceso de página');
                    return;
                  }
                  fetchUserPages(fbAccessToken.trim());
                }}
                disabled={isLoading || !fbAccessToken.trim()}
                className="w-full bg-blue-600 hover:bg-blue-700"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Verificando Token...
                  </>
                ) : (
                  <>
                    <SiFacebook className="w-4 h-4 mr-2" />
                    Configurar con Token
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {status === 'selecting_page' && (
          <div className="space-y-4">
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