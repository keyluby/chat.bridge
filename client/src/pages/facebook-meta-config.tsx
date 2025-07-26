import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ExternalLink, Settings, Shield, MessageCircle, Webhook } from 'lucide-react';

export default function FacebookMetaConfig() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Configuración de Meta para Facebook Messenger
        </h1>
        <p className="text-gray-600">
          Pasos necesarios para configurar correctamente la aplicación de Meta y habilitar el envío/recepción de mensajes
        </p>
      </div>

      {/* Current Issue */}
      <Alert className="mb-6 border-red-200 bg-red-50">
        <Shield className="h-4 w-4 text-red-600" />
        <AlertDescription className="text-red-700">
          <strong>Problema actual:</strong> Los webhooks reciben mensajes pero no pueden enviar respuestas debido a permisos insuficientes en Meta.
          Error: "(#100) Param recipient[id] must be a valid ID string"
        </AlertDescription>
      </Alert>

      {/* Meta App Configuration Steps */}
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              1. Configuración de la Aplicación Meta
            </CardTitle>
            <CardDescription>
              Configuraciones requeridas en Meta for Developers
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="font-medium">App ID Actual</h4>
                <Badge variant="outline">975392781099237</Badge>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium">Estado</h4>
                <Badge variant="secondary">En Desarrollo</Badge>
              </div>
            </div>
            
            <div className="bg-blue-50 p-4 rounded-lg">
              <h4 className="font-medium text-blue-900 mb-2">Permisos Requeridos:</h4>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>• <code>pages_manage_metadata</code> - Para gestionar páginas</li>
                <li>• <code>pages_messaging</code> - Para enviar/recibir mensajes</li>
                <li>• <code>pages_read_engagement</code> - Para leer interacciones</li>
                <li>• <code>pages_show_list</code> - Para mostrar lista de páginas</li>
              </ul>
            </div>

            <Button 
              className="w-full"
              onClick={() => window.open('https://developers.facebook.com/apps/975392781099237', '_blank')}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Abrir Meta for Developers
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Webhook className="h-5 w-5" />
              2. Configuración de Webhooks
            </CardTitle>
            <CardDescription>
              Configuración del webhook en Meta para Messenger
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-yellow-50 p-4 rounded-lg">
              <h4 className="font-medium text-yellow-900 mb-2">URL del Webhook:</h4>
              <code className="text-sm bg-white p-2 rounded border block">
                https://a8344b69-359f-4a95-8a99-e3f380030a65-00-43zmob8qn8b3.janeway.replit.dev/api/webhook/facebook-messenger/[ASSISTANT_ID]
              </code>
            </div>

            <div className="bg-green-50 p-4 rounded-lg">
              <h4 className="font-medium text-green-900 mb-2">Eventos de Webhook Requeridos:</h4>
              <ul className="text-sm text-green-800 space-y-1">
                <li>• <code>messages</code> - Mensajes entrantes</li>
                <li>• <code>messaging_postbacks</code> - Postbacks de botones</li>
                <li>• <code>message_deliveries</code> - Confirmaciones de entrega</li>
                <li>• <code>message_reads</code> - Confirmaciones de lectura</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5" />
              3. Tokens de Página
            </CardTitle>
            <CardDescription>
              Verificación y configuración de tokens de página
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert className="border-yellow-200 bg-yellow-50">
              <AlertDescription className="text-yellow-700">
                <strong>Problema identificado:</strong> Los tokens de página pueden estar expirando o no tener los permisos correctos para enviar mensajes.
              </AlertDescription>
            </Alert>

            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-2">Pasos para verificar tokens:</h4>
              <ol className="text-sm text-gray-700 space-y-2 list-decimal list-inside">
                <li>Ir a Meta for Developers → Messenger → Configuración</li>
                <li>Verificar que los tokens de página tengan permisos de envío</li>
                <li>Regenerar tokens si es necesario</li>
                <li>Probar envío manual con Graph API Explorer</li>
              </ol>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              4. Revisión de App Review
            </CardTitle>
            <CardDescription>
              Estado de revisión de la aplicación para producción
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert className="border-blue-200 bg-blue-50">
              <AlertDescription className="text-blue-700">
                Para aplicaciones en desarrollo, algunos permisos pueden estar limitados. Es posible que necesites solicitar App Review para permisos completos de messaging.
              </AlertDescription>
            </Alert>

            <div className="bg-red-50 p-4 rounded-lg">
              <h4 className="font-medium text-red-900 mb-2">Limitaciones en Modo Desarrollo:</h4>
              <ul className="text-sm text-red-800 space-y-1">
                <li>• Solo administradores de la app pueden usar Messenger</li>
                <li>• Tokens pueden tener permisos limitados</li>
                <li>• Algunas APIs requieren App Review aprobado</li>
              </ul>
            </div>

            <Button 
              variant="outline"
              onClick={() => window.open('https://developers.facebook.com/apps/975392781099237/app-review/', '_blank')}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Ver App Review Status
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Próximos Pasos Recomendados</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <h4 className="font-medium">Acciones Inmediatas:</h4>
              <ol className="text-sm space-y-1 list-decimal list-inside text-gray-600">
                <li>Verificar que la página esté conectada como administrador</li>
                <li>Regenerar token de página con permisos completos</li>
                <li>Probar envío directo con Graph API Explorer</li>
                <li>Configurar webhook events correctamente</li>
              </ol>
            </div>
            
            <div className="space-y-2">
              <h4 className="font-medium">Solución a Largo Plazo:</h4>
              <ol className="text-sm space-y-1 list-decimal list-inside text-gray-600">
                <li>Solicitar App Review para permisos de production</li>
                <li>Configurar Business Verification si es necesario</li>
                <li>Implementar manejo avanzado de errores</li>
              </ol>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}