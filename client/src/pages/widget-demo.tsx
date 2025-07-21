
import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import ChatWidget from "@/components/ChatWidget";
import { Loader2, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function WidgetDemo() {
  const params = useParams();
  const assistantId = params.assistantId ? parseInt(params.assistantId) : null;

  // Fetch assistant data
  const { data: assistant, isLoading: loadingAssistant, error: assistantError } = useQuery({
    queryKey: [`/api/assistants/${assistantId}`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}`);
      if (!response.ok) throw new Error('Assistant not found');
      return response.json();
    },
    enabled: !!assistantId,
    retry: false
  });

  // Fetch widget configuration
  const { data: widget, isLoading: loadingWidget, error: widgetError } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/widget`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}/widget`);
      if (!response.ok) throw new Error('Widget not found');
      return response.json();
    },
    enabled: !!assistantId,
    retry: false
  });

  const isLoading = loadingAssistant || loadingWidget;
  const error = assistantError || widgetError;

  if (assistantId === null || params.assistantId === 'preview') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Vista Previa del Widget</h1>
          <p className="text-gray-600">
            Esta es una vista previa. Selecciona un asistente específico para ver el widget en funcionamiento.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Cargando widget...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Error al cargar el widget. Por favor, verifica que el enlace sea correcto o contacta al administrador.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  if (!assistant || !widget) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Widget no encontrado</h1>
          <p className="text-gray-600">
            El widget solicitado no existe o no está disponible públicamente.
          </p>
        </div>
      </div>
    );
  }

  // Parse widget configuration
  const config = typeof widget.configuration === 'string' 
    ? JSON.parse(widget.configuration) 
    : widget.configuration || {};

  const widgetConfig = {
    theme: config.theme || widget.theme || 'blue',
    customColor: config.customColor || '#3B82F6',
    position: config.position || widget.position || 'bottom-right',
    size: config.size || widget.size || 'medium',
    welcomeMessage: config.welcomeMessage || widget.welcomeMessage || '¡Hola! ¿Cómo puedo ayudarte hoy?',
    isActive: config.isActive !== undefined ? config.isActive : (widget.isActive !== undefined ? widget.isActive : true),
    poweredByText: config.poweredByText || 'Powered by',
    brandName: config.brandName || 'AI Assistant',
    showPoweredBy: config.showPoweredBy !== undefined ? config.showPoweredBy : true,
    assistantSubtext: config.assistantSubtext || 'AI Agent',
    logoUrl: config.logoUrl || '',
    headerBackgroundColor: config.headerBackgroundColor || '',
    headerTextColor: config.headerTextColor || '#ffffff',
    enableAudio: config.enableAudio || false,
    enableFileUpload: config.enableFileUpload || false,
    assistantIconUrl: config.assistantIconUrl || '',
    enableMessageBuffer: config.enableMessageBuffer || false,
    bufferDelaySeconds: config.bufferDelaySeconds || 5,
    enableHumanizedResponses: config.enableHumanizedResponses || false,
    responseDelaySeconds: config.responseDelaySeconds || 2,
    maxResponseMessages: config.maxResponseMessages || 4
  };

  return (
    <div className="min-h-screen bg-gray-50" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      {/* Header with branding */}
      <div className="bg-white border-b border-gray-200 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            {assistant.logo && (
              <img 
                src={assistant.logo} 
                alt={assistant.name} 
                className="w-8 h-8 rounded object-cover"
              />
            )}
            <div>
              <h1 className="text-lg font-semibold text-gray-900">{assistant.name}</h1>
              <p className="text-sm text-gray-600">Demo del Chat Widget</p>
            </div>
          </div>
          <div className="text-sm text-gray-500">
            Desarrollado por Reply Hub
          </div>
        </div>
      </div>

      {/* Main content area with simulated website */}
      <div className="max-w-7xl mx-auto p-4">
        <div className="bg-white rounded-lg shadow-sm p-8 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Página de Demostración</h2>
          <p className="text-gray-600 mb-4">
            Esta es una página de demostración que simula un sitio web real. 
            El widget de chat aparecerá en la esquina de la pantalla y podrás interactuar con él 
            como lo haría un visitante real de tu sitio web.
          </p>
          
          <div className="grid md:grid-cols-2 gap-6 mt-8">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Funcionalidades del Widget</h3>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  Chat en tiempo real con IA
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  Diseño responsive y personalizable
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  Integración fácil con cualquier sitio web
                </li>
                {widgetConfig.enableAudio && (
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                    Mensajes de voz habilitados
                  </li>
                )}
                {widgetConfig.enableFileUpload && (
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                    Carga de archivos habilitada
                  </li>
                )}
              </ul>
            </div>
            
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Cómo Probar</h3>
              <ol className="space-y-2 text-gray-600">
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-sm font-medium">1</span>
                  Busca el ícono del chat en la esquina de la pantalla
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-sm font-medium">2</span>
                  Haz clic para abrir el widget de chat
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-sm font-medium">3</span>
                  Escribe un mensaje y prueba las funcionalidades
                </li>
              </ol>
            </div>
          </div>

          {/* Simulated content */}
          <div className="mt-12 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900">Contenido de Ejemplo</h3>
            <div className="space-y-3">
              <div className="h-4 bg-gray-200 rounded w-3/4"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              <div className="h-4 bg-gray-200 rounded w-2/3"></div>
            </div>
            <div className="h-32 bg-gray-100 rounded-lg flex items-center justify-center">
              <p className="text-gray-500">Área de contenido simulado</p>
            </div>
          </div>
        </div>
      </div>

      {/* Chat Widget */}
      <div style={{ 
        position: 'fixed',
        [widgetConfig.position === 'bottom-right' ? 'right' : 'left']: '20px',
        bottom: '20px',
        zIndex: 10000
      }}>
        <ChatWidget
          assistant={{
            id: assistant.id,
            name: assistant.name,
            logo: assistant.logo,
            n8nWebhookUrl: assistant.n8nWebhookUrl,
            n8nWebhookSecret: assistant.n8nWebhookSecret
          }}
          config={widgetConfig}
          isPreview={false}
        />
      </div>
    </div>
  );
}
