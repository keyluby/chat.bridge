import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, AlertCircle, CheckCircle, XCircle, Play, Bug } from 'lucide-react';

export default function FacebookDiagnostics() {
  const [assistantId, setAssistantId] = useState('3');
  const [isLoading, setIsLoading] = useState(false);
  const [diagnosticResults, setDiagnosticResults] = useState<any>(null);
  const [testMessage, setTestMessage] = useState('Hola, esta es una prueba del diagnóstico');

  const runDiagnostics = async () => {
    setIsLoading(true);
    setDiagnosticResults(null);

    try {
      const results: {
        timestamp: string;
        tests: Array<{
          name: string;
          status: string;
          details: string;
          data: any;
        }>;
      } = {
        timestamp: new Date().toISOString(),
        tests: []
      };

      // Test 1: Check if integration exists
      console.log('🔍 Running diagnostics for Facebook Messenger integration...');
      
      try {
        const integrationResponse = await fetch(`/api/assistants/${assistantId}/integrations/facebook-messenger`);
        const integration = integrationResponse.ok ? await integrationResponse.json() : null;
        
        results.tests.push({
          name: 'Integration Configuration',
          status: integration ? 'pass' : 'fail',
          details: integration ? `Page: ${integration.pageName} (${integration.pageId})` : 'No integration found',
          data: integration
        });
      } catch (error) {
        results.tests.push({
          name: 'Integration Configuration',
          status: 'error',
          details: `Error checking integration: ${error instanceof Error ? error.message : 'Unknown error'}`,
          data: null
        });
      }

      // Test 2: Test webhook endpoint
      try {
        const webhookTestMessage = {
          entry: [{
            messaging: [{
              sender: { id: `diagnostic_test_${Date.now()}` },
              message: { 
                text: testMessage,
                mid: `diagnostic_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
              }
            }]
          }]
        };

        const webhookResponse = await fetch(`/api/webhook/facebook-messenger/${assistantId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(webhookTestMessage)
        });

        const webhookResult = webhookResponse.ok ? await webhookResponse.json() : null;
        
        results.tests.push({
          name: 'Webhook Processing',
          status: webhookResponse.ok ? 'pass' : 'fail',
          details: webhookResponse.ok ? 'Webhook processed message successfully' : `HTTP ${webhookResponse.status}`,
          data: webhookResult
        });
      } catch (error) {
        results.tests.push({
          name: 'Webhook Processing',
          status: 'error',
          details: `Webhook test failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
          data: null
        });
      }

      // Test 3: Check recent conversations
      try {
        const conversationsResponse = await fetch(`/api/assistants/${assistantId}/conversations`);
        const conversations = conversationsResponse.ok ? await conversationsResponse.json() : [];
        
        const recentFbConversations = conversations.filter((conv: any) => 
          conv.sessionId && conv.sessionId.startsWith('fb_') && 
          new Date(conv.updatedAt) > new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
        );

        results.tests.push({
          name: 'Recent Facebook Conversations',
          status: recentFbConversations.length > 0 ? 'pass' : 'warning',
          details: `Found ${recentFbConversations.length} Facebook conversations in last 24 hours`,
          data: recentFbConversations.slice(0, 3) // First 3 conversations
        });
      } catch (error) {
        results.tests.push({
          name: 'Recent Facebook Conversations',
          status: 'error',
          details: `Error checking conversations: ${error instanceof Error ? error.message : 'Unknown error'}`,
          data: null
        });
      }

      // Test 4: Test N8N webhook connectivity
      try {
        const assistantResponse = await fetch(`/api/assistants/${assistantId}`);
        const assistant = assistantResponse.ok ? await assistantResponse.json() : null;
        
        if (assistant && assistant.n8nWebhookUrl) {
          const n8nTestResponse = await fetch(assistant.n8nWebhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId: `diagnostic_test_${Date.now()}`,
              assistantId: parseInt(assistantId),
              message: testMessage,
              platform: 'facebook_messenger',
              timestamp: new Date().toISOString()
            })
          });

          results.tests.push({
            name: 'N8N Webhook Connectivity',
            status: n8nTestResponse.ok ? 'pass' : 'fail',
            details: n8nTestResponse.ok ? 'N8N webhook responded successfully' : `N8N HTTP ${n8nTestResponse.status}`,
            data: { 
              webhookUrl: assistant.n8nWebhookUrl,
              status: n8nTestResponse.status,
              response: n8nTestResponse.ok ? await n8nTestResponse.text() : 'Failed'
            }
          });
        } else {
          results.tests.push({
            name: 'N8N Webhook Connectivity',
            status: 'fail',
            details: 'No N8N webhook URL configured for assistant',
            data: null
          });
        }
      } catch (error) {
        results.tests.push({
          name: 'N8N Webhook Connectivity',
          status: 'error',
          details: `N8N test failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
          data: null
        });
      }

      setDiagnosticResults(results);
    } catch (error) {
      console.error('Diagnostic failed:', error);
      setDiagnosticResults({
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown diagnostic error',
        tests: []
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pass':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'warning':
        return <AlertCircle className="h-4 w-4 text-yellow-500" />;
      case 'fail':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'error':
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <AlertCircle className="h-4 w-4 text-gray-400" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      pass: 'default',
      warning: 'secondary',
      fail: 'destructive',
      error: 'destructive'
    };
    return <Badge variant={variants[status] || 'outline'}>{status.toUpperCase()}</Badge>;
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          <Bug className="inline-block h-8 w-8 mr-2" />
          Diagnóstico de Facebook Messenger
        </h1>
        <p className="text-gray-600">
          Herramienta de diagnóstico para identificar problemas específicos con la integración de Facebook Messenger
        </p>
      </div>

      <div className="space-y-6">
        {/* Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Configuración de Prueba</CardTitle>
            <CardDescription>
              Configura los parámetros para el diagnóstico
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="assistantId">Assistant ID</Label>
                <Input
                  id="assistantId"
                  value={assistantId}
                  onChange={(e) => setAssistantId(e.target.value)}
                  placeholder="3"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="testMessage">Mensaje de Prueba</Label>
                <Input
                  id="testMessage"
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  placeholder="Mensaje para probar el sistema"
                />
              </div>
            </div>
            
            <Button 
              onClick={runDiagnostics} 
              disabled={isLoading || !assistantId}
              className="w-full"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Play className="h-4 w-4 mr-2" />
              )}
              Ejecutar Diagnóstico
            </Button>
          </CardContent>
        </Card>

        {/* Results */}
        {diagnosticResults && (
          <Card>
            <CardHeader>
              <CardTitle>Resultados del Diagnóstico</CardTitle>
              <CardDescription>
                Ejecutado el {new Date(diagnosticResults.timestamp).toLocaleString()}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {diagnosticResults.error && (
                <Alert className="border-red-200 bg-red-50">
                  <XCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-700">
                    <strong>Error del diagnóstico:</strong> {diagnosticResults.error}
                  </AlertDescription>
                </Alert>
              )}

              {diagnosticResults.tests.map((test: any, index: number) => (
                <div key={index} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {getStatusIcon(test.status)}
                      <h4 className="font-medium">{test.name}</h4>
                    </div>
                    {getStatusBadge(test.status)}
                  </div>
                  
                  <p className="text-sm text-gray-600 mb-3">{test.details}</p>
                  
                  {test.data && (
                    <details className="mt-2">
                      <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-700">
                        Ver datos técnicos
                      </summary>
                      <pre className="text-xs bg-gray-100 p-2 rounded mt-2 overflow-auto max-h-32">
                        {JSON.stringify(test.data, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              ))}

              {/* Summary */}
              <div className="mt-6 pt-4 border-t">
                <h4 className="font-medium mb-2">Resumen</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                  {['pass', 'warning', 'fail', 'error'].map(status => {
                    const count = diagnosticResults.tests.filter((test: any) => test.status === status).length;
                    return (
                      <div key={status} className="space-y-1">
                        <div className="text-2xl font-bold">{count}</div>
                        <div className="text-xs text-gray-500">{status.toUpperCase()}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Common Issues */}
        <Card>
          <CardHeader>
            <CardTitle>Problemas Comunes</CardTitle>
            <CardDescription>
              Soluciones para los errores más frecuentes
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert className="border-red-200 bg-red-50">
              <XCircle className="h-4 w-4 text-red-600" />
              <AlertDescription className="text-red-700">
                <strong>Error "#100 Param recipient[id] must be a valid ID string":</strong><br />
                Este error indica que el sistema no puede enviar mensajes de vuelta porque el ID del destinatario no es válido.
                Esto usualmente ocurre cuando los permisos de la aplicación Meta no están configurados correctamente.
              </AlertDescription>
            </Alert>

            <div className="bg-blue-50 p-4 rounded-lg">
              <h4 className="font-medium text-blue-900 mb-2">Posibles soluciones:</h4>
              <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
                <li>Verificar que la aplicación Meta tenga permisos de <code>pages_messaging</code></li>
                <li>Asegurar que el token de página no haya expirado</li>
                <li>Confirmar que la página esté conectada con permisos de administrador</li>
                <li>Revisar que el webhook esté configurado con los eventos correctos</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}