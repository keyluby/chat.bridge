import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, CheckCircle, XCircle, ExternalLink, QrCode, Smartphone } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface WhatsAppCoexistenceProps {
  assistantId: number;
  onSuccess?: () => void;
}

export function WhatsAppCoexistenceIntegration({ assistantId, onSuccess }: WhatsAppCoexistenceProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [config, setConfig] = useState({
    accessToken: '',
    wabaId: '',
    phoneNumberId: '',
    businessDisplayName: '',
    phoneNumber: ''
  });
  const [status, setStatus] = useState<'idle' | 'configuring' | 'connecting' | 'connected' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [embeddedSignupUrl, setEmbeddedSignupUrl] = useState('');
  const [qrCodeData, setQrCodeData] = useState('');
  const { toast } = useToast();

  const handleConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setStatus('configuring');
    setErrorMessage('');

    try {
      const response = await fetch(`/api/assistants/${assistantId}/whatsapp/coexistence/setup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(config),
      });

      const result = await response.json();

      if (response.ok) {
        setStatus('connected');
        toast({
          title: "WhatsApp Business API configurado",
          description: "La integración con WhatsApp Business API está activa",
        });
        onSuccess?.();
      } else {
        setStatus('error');
        setErrorMessage(result.message || 'Error al configurar WhatsApp Business API');
      }
    } catch (error) {
      setStatus('error');
      setErrorMessage('Error de conexión al configurar WhatsApp Business API');
    } finally {
      setIsLoading(false);
    }
  };

  const startEmbeddedSignup = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/assistants/${assistantId}/whatsapp/coexistence/embedded-signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          businessDisplayName: config.businessDisplayName || 'Mi Negocio'
        }),
      });

      const result = await response.json();
      
      if (response.ok) {
        setEmbeddedSignupUrl(result.embeddedSignupUrl);
        setStatus('connecting');
      } else {
        setErrorMessage(result.message || 'Error al iniciar Embedded Signup');
        setStatus('error');
      }
    } catch (error) {
      setErrorMessage('Error de conexión al iniciar Embedded Signup');
      setStatus('error');
    } finally {
      setIsLoading(false);
    }
  };

  const checkConnectionStatus = async () => {
    try {
      const response = await fetch(`/api/assistants/${assistantId}/whatsapp/coexistence/status`);
      const result = await response.json();
      
      if (result.connected) {
        setStatus('connected');
        setConfig(prev => ({
          ...prev,
          ...result.config
        }));
      }
    } catch (error) {
      console.error('Error checking status:', error);
    }
  };

  useEffect(() => {
    checkConnectionStatus();
  }, [assistantId]);

  if (status === 'connected') {
    return (
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-green-500" />
            WhatsApp Business API Conectado
          </CardTitle>
          <CardDescription>
            Tu número de WhatsApp está conectado via Meta Business API con Coexistence activo
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <Label className="text-muted-foreground">Número de WhatsApp</Label>
                <p className="font-medium">{config.phoneNumber}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Nombre del Negocio</Label>
                <p className="font-medium">{config.businessDisplayName}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">WABA ID</Label>
                <p className="font-mono text-xs">{config.wabaId}</p>
              </div>
              <div>
                <Label className="text-muted-foreground">Phone Number ID</Label>
                <p className="font-mono text-xs">{config.phoneNumberId}</p>
              </div>
            </div>
            
            <Alert>
              <Smartphone className="h-4 w-4" />
              <AlertDescription>
                Coexistence activo: Puedes usar tanto la app de WhatsApp Business como esta plataforma.
                Las conversaciones se sincronizan automáticamente entre ambos.
              </AlertDescription>
            </Alert>

            <Button
              variant="outline"
              onClick={() => setStatus('idle')}
              className="w-full"
            >
              Reconfigurar WhatsApp
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <QrCode className="h-5 w-5" />
          Configurar WhatsApp Business API (Coexistence)
        </CardTitle>
        <CardDescription>
          Conecta tu número de WhatsApp Business existente usando Meta Business API oficial
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          {/* Embedded Signup Option */}
          <div className="border rounded-lg p-4 space-y-4">
            <div>
              <h3 className="font-semibold text-lg">Opción 1: Embedded Signup (Recomendado)</h3>
              <p className="text-sm text-muted-foreground">
                Conecta tu número de WhatsApp Business existente de forma segura via Meta
              </p>
            </div>
            
            <div>
              <Label htmlFor="businessName">Nombre de tu negocio</Label>
              <Input
                id="businessName"
                value={config.businessDisplayName}
                onChange={(e) => setConfig(prev => ({ ...prev, businessDisplayName: e.target.value }))}
                placeholder="Mi Empresa"
              />
            </div>

            {embeddedSignupUrl ? (
              <div className="space-y-3">
                <Alert>
                  <ExternalLink className="h-4 w-4" />
                  <AlertDescription>
                    Haz clic en el enlace para conectar tu WhatsApp Business con Meta
                  </AlertDescription>
                </Alert>
                <Button
                  onClick={() => window.open(embeddedSignupUrl, '_blank')}
                  className="w-full"
                  size="lg"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Conectar WhatsApp Business
                </Button>
              </div>
            ) : (
              <Button
                onClick={startEmbeddedSignup}
                disabled={isLoading || !config.businessDisplayName.trim()}
                className="w-full"
                size="lg"
              >
                {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Iniciar Configuración Segura
              </Button>
            )}
          </div>

          {/* Manual Configuration Option */}
          <div className="border rounded-lg p-4 space-y-4">
            <div>
              <h3 className="font-semibold text-lg">Opción 2: Configuración Manual</h3>
              <p className="text-sm text-muted-foreground">
                Ingresa manualmente las credenciales de tu Meta Business API
              </p>
            </div>

            <form onSubmit={handleConfigSubmit} className="space-y-4">
              <div>
                <Label htmlFor="accessToken">Access Token</Label>
                <Input
                  id="accessToken"
                  type="password"
                  value={config.accessToken}
                  onChange={(e) => setConfig(prev => ({ ...prev, accessToken: e.target.value }))}
                  placeholder="Token permanente desde Meta for Developers"
                />
              </div>

              <div>
                <Label htmlFor="wabaId">WhatsApp Business Account ID</Label>
                <Input
                  id="wabaId"
                  value={config.wabaId}
                  onChange={(e) => setConfig(prev => ({ ...prev, wabaId: e.target.value }))}
                  placeholder="ID de tu cuenta WABA"
                />
              </div>

              <div>
                <Label htmlFor="phoneNumberId">Phone Number ID</Label>
                <Input
                  id="phoneNumberId"
                  value={config.phoneNumberId}
                  onChange={(e) => setConfig(prev => ({ ...prev, phoneNumberId: e.target.value }))}
                  placeholder="ID del número de teléfono"
                />
              </div>

              <div>
                <Label htmlFor="phoneNumber">Número de WhatsApp</Label>
                <Input
                  id="phoneNumber"
                  value={config.phoneNumber}
                  onChange={(e) => setConfig(prev => ({ ...prev, phoneNumber: e.target.value }))}
                  placeholder="+1234567890"
                />
              </div>

              <Button
                type="submit"
                disabled={isLoading || !config.accessToken || !config.wabaId || !config.phoneNumberId}
                className="w-full"
              >
                {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Configurar WhatsApp Business API
              </Button>
            </form>
          </div>

          {status === 'error' && (
            <Alert variant="destructive">
              <XCircle className="h-4 w-4" />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <Alert>
            <ExternalLink className="h-4 w-4" />
            <AlertDescription>
              Para obtener tus credenciales: <br />
              1. Ve a <a href="https://developers.facebook.com/apps/" target="_blank" className="underline">Meta for Developers</a><br />
              2. Selecciona tu app → WhatsApp → API Setup<br />
              3. Genera un token de acceso permanente<br />
              4. Copia el WABA ID y Phone Number ID
            </AlertDescription>
          </Alert>
        </div>
      </CardContent>
    </Card>
  );
}