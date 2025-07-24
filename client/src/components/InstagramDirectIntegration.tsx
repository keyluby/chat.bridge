import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, CheckCircle, XCircle, ExternalLink, MessageCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { SiInstagram } from 'react-icons/si';

// Facebook SDK configuration for Instagram Business Login
declare global {
  interface Window {
    fbAsyncInit: () => void;
    FB: any;
  }
}

interface InstagramDirectProps {
  assistantId: number;
  onSuccess?: () => void;
}

interface InstagramAccount {
  id: string;
  username: string;
  name: string;
  profile_picture_url?: string;
  pageAccessToken?: string;
}

export function InstagramDirectIntegration({ assistantId, onSuccess }: InstagramDirectProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [fbSdkLoaded, setFbSdkLoaded] = useState(false);
  const [fbAccessToken, setFbAccessToken] = useState('');
  const [instagramAccounts, setInstagramAccounts] = useState<InstagramAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [status, setStatus] = useState<'idle' | 'authenticating' | 'selecting_account' | 'configuring' | 'connected' | 'error'>('idle');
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
      const response = await fetch(`/api/assistants/${assistantId}/integrations/instagram-direct`);
      if (response.ok) {
        const integration = await response.json();
        if (integration) {
          setExistingIntegration(integration);
          setStatus('connected');
        }
      }
    } catch (error) {
      console.log('No existing Instagram integration found');
    }
  };

  const handleInstagramLogin = () => {
    // Manual token input approach to avoid domain issues
    setStatus('authenticating');
    setErrorMessage('');
  };

  const fetchInstagramAccounts = async (accessToken: string) => {
    try {
      // First get user's Facebook pages
      const pagesResponse = await fetch(`https://graph.facebook.com/me/accounts?access_token=${accessToken}&fields=id,name,access_token`);
      const pagesData = await pagesResponse.json();
      
      if (pagesData.error) {
        throw new Error(pagesData.error.message);
      }

      const accounts: InstagramAccount[] = [];
      
      // For each page, check if it has an Instagram Business account
      for (const page of pagesData.data) {
        try {
          const igResponse = await fetch(`https://graph.facebook.com/${page.id}?fields=instagram_business_account&access_token=${page.access_token}`);
          const igData = await igResponse.json();
          
          if (igData.instagram_business_account) {
            const igAccountResponse = await fetch(`https://graph.facebook.com/${igData.instagram_business_account.id}?fields=id,username,name,profile_picture_url&access_token=${page.access_token}`);
            const igAccountData = await igAccountResponse.json();
            
            if (!igAccountData.error) {
              accounts.push({
                ...igAccountData,
                pageAccessToken: page.access_token
              });
            }
          }
        } catch (error) {
          console.log(`No Instagram account found for page ${page.name}`);
        }
      }

      if (accounts.length === 0) {
        throw new Error('No se encontraron cuentas de Instagram Business conectadas a tus páginas de Facebook');
      }

      setInstagramAccounts(accounts);
      setStatus('selecting_account');
      setIsLoading(false);
    } catch (error) {
      setStatus('error');
      setErrorMessage(`Error al obtener cuentas de Instagram: ${error instanceof Error ? error.message : 'Error desconocido'}`);
      setIsLoading(false);
    }
  };

  const handleAccountSelection = async (accountId: string) => {
    const selectedAccount = instagramAccounts.find(account => account.id === accountId);
    if (!selectedAccount) return;

    setIsLoading(true);
    setStatus('configuring');
    setSelectedAccountId(accountId);

    try {
      // Configure webhook and save integration
      const response = await fetch(`/api/assistants/${assistantId}/integrations/instagram-direct`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          instagramAccountId: selectedAccount.id,
          username: selectedAccount.username,
          name: selectedAccount.name,
          accessToken: selectedAccount.pageAccessToken,
          platformAccountId: selectedAccount.id,
          configuration: {
            webhookUrl: `${window.location.origin}/api/webhook/instagram-direct/${assistantId}`,
            profilePicture: selectedAccount.profile_picture_url
          }
        }),
      });

      const result = await response.json();

      if (response.ok) {
        setStatus('connected');
        setExistingIntegration(result);
        toast({
          title: "Instagram Direct configurado",
          description: `Integración activa para la cuenta: @${selectedAccount.username}`,
        });
        onSuccess?.();
      } else {
        setStatus('error');
        setErrorMessage(result.message || 'Error al configurar Instagram Direct');
      }
    } catch (error) {
      setStatus('error');
      setErrorMessage('Error de conexión al configurar Instagram Direct');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/assistants/${assistantId}/integrations/instagram-direct`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setExistingIntegration(null);
        setStatus('idle');
        setInstagramAccounts([]);
        setSelectedAccountId('');
        toast({
          title: "Instagram Direct desconectado",
          description: "La integración ha sido desactivada",
        });
      }
    } catch (error) {
      setErrorMessage('Error al desconectar Instagram Direct');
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
        return <Loader2 className="h-5 w-5 animate-spin text-pink-500" />;
      default:
        return <MessageCircle className="h-5 w-5 text-gray-400" />;
    }
  };

  if (status === 'connected' && existingIntegration) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SiInstagram className="h-5 w-5 text-pink-600" />
            Instagram Direct
            {renderStatusIndicator()}
          </CardTitle>
          <CardDescription>
            Integración activa con la cuenta: @{existingIntegration.username}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-green-50 p-4 rounded-lg">
            <div className="flex items-center gap-2 text-green-700">
              <CheckCircle className="h-4 w-4" />
              <span className="font-medium">Conectado exitosamente</span>
            </div>
            <p className="text-green-600 text-sm mt-1">
              Los mensajes directos de Instagram se están recibiendo correctamente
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
              onClick={() => window.open(`https://instagram.com/${existingIntegration.username}`, '_blank')}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Ver Perfil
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
          <SiInstagram className="h-5 w-5 text-pink-600" />
          Instagram Direct
          {renderStatusIndicator()}
        </CardTitle>
        <CardDescription>
          Conecta tu cuenta de Instagram Business para recibir mensajes directos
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
                  <p className="font-medium">Configuración Manual de Instagram Direct</p>
                  <p className="text-sm text-gray-600">
                    Para configurar la integración, obtén manualmente los siguientes datos desde Facebook Developers:
                  </p>
                  <ol className="text-sm space-y-1 list-decimal list-inside text-gray-600">
                    <li>Ve a <a href="https://developers.facebook.com/apps/" target="_blank" className="text-pink-600 underline">Facebook Developers</a></li>
                    <li>Crea o selecciona tu aplicación</li>
                    <li>Ve a "Productos" → "Instagram" → "Configuración"</li>
                    <li>Conecta tu cuenta de Instagram Business</li>
                    <li>Copia el "Token de acceso de usuario"</li>
                  </ol>
                </div>
              </AlertDescription>
            </Alert>
            
            <div className="space-y-3">
              <Label htmlFor="instagramAccessToken">Token de Acceso de Instagram</Label>
              <Input
                id="instagramAccessToken"
                type="text"
                placeholder="Pega aquí tu token de acceso de Instagram"
                value={fbAccessToken}
                onChange={(e) => setFbAccessToken(e.target.value)}
                className="font-mono text-sm"
              />
              <Button 
                onClick={() => {
                  if (!fbAccessToken.trim()) {
                    setErrorMessage('Por favor, ingresa el token de acceso de Instagram');
                    return;
                  }
                  fetchInstagramAccounts(fbAccessToken.trim());
                }}
                disabled={isLoading || !fbAccessToken.trim()}
                className="w-full bg-pink-600 hover:bg-pink-700"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Verificando Token...
                  </>
                ) : (
                  <>
                    <SiInstagram className="w-4 h-4 mr-2" />
                    Configurar con Token
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {status === 'selecting_account' && (
          <div className="space-y-4">
            <h4 className="font-medium">Selecciona tu cuenta de Instagram:</h4>
            <div className="space-y-2">
              {instagramAccounts.map((account) => (
                <div key={account.id} className="border rounded-lg p-3 hover:bg-gray-50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {account.profile_picture_url && (
                        <img
                          src={account.profile_picture_url}
                          alt={account.username}
                          className="w-10 h-10 rounded-full"
                        />
                      )}
                      <div>
                        <h5 className="font-medium">@{account.username}</h5>
                        <p className="text-sm text-gray-500">{account.name}</p>
                      </div>
                    </div>
                    <Button
                      onClick={() => handleAccountSelection(account.id)}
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
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-pink-500" />
            <p className="text-gray-600">
              {status === 'authenticating' ? 'Autenticando con Instagram...' : 'Configurando integración...'}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default InstagramDirectIntegration;