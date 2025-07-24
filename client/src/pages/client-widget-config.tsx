import React, { useState, useEffect, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { insertWidgetSchema } from "@shared/schema";
import ChatWidget from "@/components/ChatWidget";
import ClientSidebar from "@/components/ClientSidebar";
import EvolutionWhatsAppIntegration from "@/components/EvolutionWhatsAppIntegration";
import { WhatsAppCoexistenceIntegration } from "@/components/WhatsAppCoexistenceIntegration";
import FacebookMessengerIntegration from "@/components/FacebookMessengerIntegration";
import InstagramDirectIntegration from "@/components/InstagramDirectIntegration";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { MessageCircle, Share2, Facebook, Instagram } from "lucide-react";
import { 
  Bot, 
  Save, 
  ArrowLeft,
  Settings,
  Palette,
  Monitor,
  Code,
  Eye,
  MessageSquare,
  Smartphone,
  Tablet,
  Laptop,
  Info,
  Copy,
  Check,
  CheckCircle,
  XCircle,
  Globe,
  Image,
  Mic,
  Paperclip,
  Upload,
  X,
  Clock,
  Users,
  AlertTriangle
} from "lucide-react";
import type { Agency, Client, Assistant } from "@shared/schema";

const AGENCY_ID = 1;

// Widget configuration schema
const widgetConfigSchema = z.object({
  assistantId: z.number().min(1, "Debe seleccionar un asistente"),
  theme: z.enum(["blue", "green", "orange", "purple", "custom"]).default("blue"),
  customColor: z.string().optional(),
  position: z.enum(["bottom-right", "bottom-left"]).default("bottom-right"),
  size: z.enum(["small", "medium", "large"]).default("medium"),
  welcomeMessage: z.string().min(1, "El mensaje de bienvenida es requerido"),
  isActive: z.boolean().default(true),
  poweredByText: z.string().optional(),
  brandName: z.string().optional(),
  showPoweredBy: z.boolean().default(true),
  assistantSubtext: z.string().default("AI Agent"),
  logoUrl: z.string().optional(),
  headerBackgroundColor: z.string().optional(),
  headerTextColor: z.string().default("#ffffff"),
  enableAudio: z.boolean().default(false),
  enableFileUpload: z.boolean().default(false),
  assistantIconUrl: z.string().optional(),
  enableMessageBuffer: z.boolean().default(false),
  bufferDelaySeconds: z.number().min(3).max(30).default(5),
  enableHumanizedResponses: z.boolean().default(false),
  responseDelaySeconds: z.number().min(1).max(10).default(2),
  maxResponseMessages: z.number().min(1).max(6).default(4)
});

type WidgetConfigData = z.infer<typeof widgetConfigSchema>;

// Color palette for themes
const themeColors = {
  blue: { primary: "#3b82f6", secondary: "#dbeafe", accent: "#1e40af" },
  green: { primary: "#10b981", secondary: "#d1fae5", accent: "#047857" },
  orange: { primary: "#f59e0b", secondary: "#fef3c7", accent: "#d97706" },
  purple: { primary: "#8b5cf6", secondary: "#e9d5ff", accent: "#7c3aed" }
};

// Size configurations
const sizeConfigs = {
  small: { width: "300px", height: "400px" },
  medium: { width: "350px", height: "500px" },
  large: { width: "400px", height: "600px" }
};

export default function ClientWidgetConfig() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const [clientSession] = useSessionStorage("clientSession", null);

  console.log('🔧 ClientWidgetConfig params:', params);
  console.log('🔧 Current location:', location);

  // Get client ID from URL params (for agency view) or session (for client direct login)
  const clientId = params?.clientId ? parseInt(params.clientId as string) : (clientSession as any)?.clientId;
  const isAgencyView = !!params?.clientId;

  console.log('🔧 isAgencyView:', isAgencyView, 'clientId from params:', params?.clientId, 'clientSession:', clientSession);

  // Early return if no client ID
  if (!clientId) {
    console.error('🚨 No client ID found in params or session');
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Error de Configuración</h1>
          <p className="text-gray-600 mb-4">No se pudo identificar el cliente.</p>
          <Button onClick={() => setLocation('/')}>Volver al Dashboard</Button>
        </div>
      </div>
    );
  }

  // Handle different route patterns:
  // /client/:clientId/widget/:assistantId (new widget creation from client view)
  // /client/:clientId/widget/:id/configure (edit existing widget from client view)
  // /client-widget/:assistantId (direct client access - new widget)
  // /client-widget/:id/configure (direct client access - edit widget)
  const isEditMode = location.includes('/configure');
  const assistantId = params.assistantId ? parseInt(params.assistantId) : null;

  // Extract widget ID
  let widgetId = null;
  if (isEditMode && params.id) {
    const idStr = params.id.toString();
    const numericId = idStr.replace('widget_', ''); // Remove 'widget_' prefix if present
    widgetId = parseInt(numericId);
  }

  console.log('Edit mode:', isEditMode, 'Widget ID:', widgetId, 'Assistant ID:', assistantId, 'Client ID:', clientId);

  const [activeTab, setActiveTab] = useState("general");
  const [copiedCode, setCopiedCode] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<string | null>(null);
  const [widgetExpanded, setWidgetExpanded] = useState(true);

  const form = useForm<WidgetConfigData>({
    resolver: zodResolver(widgetConfigSchema),
    defaultValues: {
      assistantId: assistantId || 0,
      theme: "blue",
      customColor: "#3B82F6",
      position: "bottom-right",
      size: "medium",
      welcomeMessage: "¡Hola! ¿Cómo puedo ayudarte hoy?",
      isActive: true,
      poweredByText: "Powered by",
      brandName: "AI Assistant",
      showPoweredBy: true,
      assistantSubtext: "AI Agent",
      logoUrl: "",
      headerBackgroundColor: "",
      headerTextColor: "#ffffff",
      enableAudio: false,
      enableFileUpload: false,
      assistantIconUrl: "",
      enableMessageBuffer: false,
      bufferDelaySeconds: 5,
      enableHumanizedResponses: false,
      responseDelaySeconds: 2,
      maxResponseMessages: 4
    }
  });

  // Efecto para establecer el assistantId cuando se viene desde configuración
  useEffect(() => {
    if (assistantId && !isEditMode) {
      form.setValue('assistantId', assistantId);
    }
  }, [assistantId, isEditMode, form]);

  // Fetch all clients (for agency view context)
  const { data: allClients = [] } = useQuery({
    queryKey: ['/api/agencies/1/clients'],
    enabled: !!clientId && isAgencyView,
    staleTime: 30000, // Cache for 30 seconds
  });

  // Get current client data efficiently
  const currentClient = React.useMemo(() => {
    if (isAgencyView) {
      return (allClients as any[]).find((c: any) => c.id === clientId);
    }
    return clientSession ? {
      id: (clientSession as any).clientId,
      name: (clientSession as any).name,
      email: (clientSession as any).email
    } : null;
  }, [allClients, clientId, isAgencyView, clientSession]);

  // Fetch specific client data
  const { data: client } = useQuery({
    queryKey: [`/api/clients/${clientId}`],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}`);
      if (!response.ok) throw new Error('Error al cargar cliente');
      return response.json();
    },
    enabled: !!clientId
  });

  // Fetch all assistants (for selection)
  const { data: allAssistants = [] } = useQuery({
    queryKey: ['/api/agencies/1/assistants'],
    enabled: !!clientId,
    staleTime: 30000, // Cache for 30 seconds
  });

  // Filter assistants by client and memoize
  const clientAssistants = React.useMemo(() => 
    (allAssistants as any[]).filter((a: any) => a.clientId === clientId), 
    [allAssistants, clientId]
  );

  // Fetch existing widget data if editing
  const { data: existingWidget, isLoading: loadingWidget } = useQuery({
    queryKey: [`/api/widgets/${widgetId}`],
    queryFn: async () => {
      const response = await fetch(`/api/widgets/${widgetId}`);
      if (!response.ok) throw new Error('Error al cargar el widget');
      const data = await response.json();

      console.log('Loaded widget data:', data);

      return data;
    },
    enabled: isEditMode && !!widgetId
  });

  // Watch form values for preview - declare after form is established
  const watchedValues = form.watch();

  // Find the current assistant
  const selectedAssistant = React.useMemo(() => {
    // If we have an assistantId from URL params, use that
    if (assistantId) {
      return clientAssistants.find((a: any) => a.id === assistantId);
    }
    // If we're in edit mode, use the assistant from the widget data
    if (isEditMode && existingWidget?.assistantId) {
      return clientAssistants.find((a: any) => a.id === existingWidget.assistantId);
    }
    // Otherwise use the form value
    return clientAssistants.find((a: any) => a.id === watchedValues?.assistantId);
  }, [clientAssistants, assistantId, isEditMode, existingWidget, watchedValues?.assistantId]);

  // Efecto para actualizar el formulario cuando se cargan los datos
  useEffect(() => {
    if (existingWidget && isEditMode) {
      const config = existingWidget.configuration || {};
      const formData = {
        assistantId: existingWidget.assistantId || 0,
        theme: config.theme || existingWidget.theme || 'blue',
        customColor: config.customColor || '#3B82F6',
        position: config.position || existingWidget.position || 'bottom-right',
        size: config.size || existingWidget.size || 'medium',
        welcomeMessage: config.welcomeMessage || existingWidget.welcomeMessage || '¡Hola! ¿Cómo puedo ayudarte hoy?',
        isActive: config.isActive !== undefined ? config.isActive : (existingWidget.isActive !== undefined ? existingWidget.isActive : true),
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

      console.log('Updating form with loaded data:', formData);
      form.reset(formData);
    }
  }, [existingWidget, isEditMode, form]);

  // Fetch widget by assistant if creating new
  const { data: existingWidgetByAssistant } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/widget`],
    queryFn: async () => {
      try {
        const response = await fetch(`/api/assistants/${assistantId}/widget`);
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Error al cargar el widget');
        const data = await response.json();

        console.log('Loaded assistant widget data:', data);

        // Si hay un widget existente, actualizar el formulario
        if (data) {
          const config = data.configuration || {};
          const formData = {
            assistantId: data.assistantId || assistantId,
            theme: data.theme || config.theme || 'blue',
            customColor: config.customColor || '#3B82F6',
            position: data.position || config.position || 'bottom-right',
            size: data.size || config.size || 'medium',
            welcomeMessage: data.welcomeMessage || config.welcomeMessage || '¡Hola! ¿Cómo puedo ayudarte hoy?',
            isActive: data.isActive !== undefined ? data.isActive : true,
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

          console.log('Assistant widget form data to set:', formData);

          // Usar setTimeout para asegurar que el reset se ejecute después del render
          setTimeout(() => {
            form.reset(formData);
          }, 100);
        }

        return data;
      } catch (error) {
        console.log('No existing widget found for assistant', assistantId);
        return null;
      }
    },
    enabled: !isEditMode && !!assistantId,
    retry: false
  });

  

  // Save widget mutation
  const saveWidget = useMutation({
    mutationFn: async (data: WidgetConfigData) => {
      const url = isEditMode ? `/api/widgets/${widgetId}` : '/api/widgets';
      const method = isEditMode ? 'PUT' : 'POST';

      console.log('Saving widget with data:', data);

      // Para editar, enviar toda la configuración
      if (isEditMode) {
        const response = await fetch(url, {
          method: method,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(data)
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || 'Error al actualizar widget');
        }

        return response.json();
      } else {
        // Para crear, usar el formato correcto con assistantId y configuration
        const widgetData = {
          assistantId: data.assistantId,
          configuration: data,
          theme: data.theme,
          position: data.position,
          size: data.size,
          welcomeMessage: data.welcomeMessage,
          isActive: data.isActive
        };
        const response = await fetch(url, {
          method: method,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(widgetData)
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || 'Error al crear widget');
        }

        return response.json();
      }
    },
    onSuccess: (data) => {
      console.log('Widget saved successfully:', data);

      // Invalidar queries específicas en lugar de limpiar todo
      queryClient.invalidateQueries({ queryKey: [`/api/widgets/${widgetId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}/widget`] });

      toast({
        title: isEditMode ? "Widget actualizado" : "Widget creado",
        description: isEditMode 
          ? "Los cambios han sido guardados correctamente." 
          : "El widget ha sido creado exitosamente."
      });

      // Navigate back to assistant configuration
      if (selectedAssistant) {
        setLocation(`/assistant/${selectedAssistant.id}/configure`);
      } else {
        setLocation('/assistants');
      }
    },
    onError: (error) => {
      console.error('Error saving widget:', error);
      toast({
        title: "Error",
        description: error.message || "No se pudo guardar el widget. Intenta nuevamente.",
        variant: "destructive"
      });
    }
  });



  const handleSubmit = (data: WidgetConfigData) => {
    saveWidget.mutate(data);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
    toast({
      title: "Código copiado",
      description: "El código de inserción ha sido copiado al portapapeles."
    });
  };

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>, type: 'logo' | 'assistant', onChange: (value: string) => void) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Error",
        description: "El archivo es demasiado grande. El tamaño máximo es 5MB.",
        variant: "destructive"
      });
      return;
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Error",
        description: "Solo se permiten archivos de imagen.",
        variant: "destructive"
      });
      return;
    }

    setUploadingImage(type);

    try {
      const formData = new FormData();
      formData.append('image', file);

      const response = await fetch('/api/widgets/upload-image', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Error al subir la imagen');
      }

      const data = await response.json();
      onChange(data.imageUrl);

      toast({
        title: "Imagen subida",
        description: "La imagen se ha subido correctamente."
      });
    } catch (error) {
      console.error('Error uploading image:', error);
      toast({
        title: "Error",
        description: "No se pudo subir la imagen. Intenta nuevamente.",
        variant: "destructive"
      });
    } finally {
      setUploadingImage(null);
      // Clear the input
      event.target.value = '';
    }
  };

  const generateEmbedCode = () => {
    if (!selectedAssistant) return "";

    return `<script>
  (function() {
    var script = document.createElement('script');
    script.src = '${window.location.origin}/widget.js';
    script.async = true;
    script.onload = function() {
      ChatBridge.init({
        assistantId: ${selectedAssistant.id},
        theme: '${watchedValues.theme}',
        position: '${watchedValues.position}',
        size: '${watchedValues.size}',
        welcomeMessage: '${watchedValues.welcomeMessage}'
      });
    };
    document.head.appendChild(script);
  })();
</script>`;
  };

  // Widget Preview Component
  const WidgetPreview = () => {
    // El widget siempre debe estar expandido por defecto
    // Solo se minimiza cuando el usuario hace clic explícitamente
    const [isWidgetOpen, setIsWidgetOpen] = useState(true);

    // Si no hay asistente seleccionado, mostrar mensaje informativo
    if (!selectedAssistant) {
      return (
        <div className="relative bg-gray-100 rounded-lg p-4 min-h-[600px] flex items-center justify-center">
          <div className="text-center text-gray-500">
            <Bot className="w-12 h-12 mx-auto mb-3 text-gray-400" />
            <p className="text-sm">Cargando información del asistente...</p>
            <p className="text-xs text-gray-400 mt-1">La vista previa aparecerá en un momento</p>
          </div>
        </div>
      );
    }

    const themeColors = {
      blue: '#3b82f6',
      green: '#10b981',
      orange: '#f59e0b',
      purple: '#8b5cf6'
    };

    const primaryColor = watchedValues.theme === 'custom' && watchedValues.customColor 
      ? watchedValues.customColor 
      : themeColors[watchedValues.theme as keyof typeof themeColors] || themeColors.blue;

    // Calcular altura mínima basada en el tamaño del widget
    const getMinHeight = () => {
      const sizes = {
        small: 500,
        medium: 600,
        large: 750
      };
      return sizes[watchedValues.size as keyof typeof sizes] || 600;
    };

    // Vista previa contenida en la tarjeta con overflow controlado
    return (
      <div 
        className="bg-gray-50 rounded-lg relative border border-gray-200" 
        style={{ 
          minHeight: `${getMinHeight()}px`,
          maxWidth: '100%',
          padding: '1.5rem',
          paddingBottom: widgetExpanded ? 
            (watchedValues.size === 'small' ? '400px' : 
             watchedValues.size === 'large' ? '500px' : '450px') : '1.5rem'
        }}
      >
        {/* Simulación de página web de fondo */}
        <div className="absolute inset-6 bg-white rounded-lg">
          <div className="p-4 space-y-3">
            <div className="h-4 bg-gray-200 rounded w-3/4"></div>
            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            <div className="h-4 bg-gray-200 rounded w-2/3"></div>
            <div className="h-20 bg-gray-100 rounded"></div>
          </div>
        </div>

        {/* Widget flotante contenido */}
        <div className={`absolute z-10 ${watchedValues.position === 'bottom-right' ? 'bottom-6 right-6' : 'bottom-6 left-6'}`}>
          <button
            onClick={() => setWidgetExpanded(!widgetExpanded)}
            className="w-14 h-14 rounded-full shadow-lg hover:scale-105 transition-all duration-200 flex items-center justify-center text-white relative"
            style={{ backgroundColor: primaryColor }}
            title={`${widgetExpanded ? 'Minimizar' : 'Expandir'} chat con ${selectedAssistant.name}`}
          >
            {watchedValues.assistantIconUrl ? (
              <img 
                src={watchedValues.assistantIconUrl} 
                alt={selectedAssistant.name}
                className="w-10 h-10 rounded-full object-cover"
              />
            ) : watchedValues.logoUrl ? (
              <img 
                src={watchedValues.logoUrl} 
                alt={selectedAssistant.name}
                className="w-10 h-10 rounded-full object-cover"
              />
            ) : (
              <MessageCircle className="w-5 h-5" />
            )}
            {/* Indicador de estado en línea */}
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-white"></div>
          </button>

          {/* Widget expandido con ChatWidget original */}
          {widgetExpanded && (
            <div 
              className={`absolute z-20 ${
                watchedValues.position === 'bottom-right' ? 'right-0' : 'left-0'
              }`}
              style={{ 
                width: watchedValues.size === 'small' ? '320px' : 
                       watchedValues.size === 'large' ? '448px' : '384px',
                height: watchedValues.size === 'small' ? '450px' : 
                        watchedValues.size === 'large' ? '600px' : '512px',
                bottom: '4rem'
              }}
            >
              <ChatWidget
                assistant={{
                  id: selectedAssistant.id,
                  name: selectedAssistant.name,
                  logo: selectedAssistant.logo,
                  n8nWebhookUrl: selectedAssistant.n8nWebhookUrl,
                  n8nWebhookSecret: selectedAssistant.n8nWebhookSecret
                }}
                config={{
                  theme: watchedValues.theme,
                  customColor: watchedValues.customColor,
                  position: watchedValues.position,
                  size: watchedValues.size,
                  welcomeMessage: watchedValues.welcomeMessage,
                  isActive: watchedValues.isActive,
                  poweredByText: watchedValues.poweredByText,
                  brandName: watchedValues.brandName,
                  showPoweredBy: watchedValues.showPoweredBy,
                  assistantSubtext: watchedValues.assistantSubtext,
                  logoUrl: watchedValues.logoUrl,
                  headerBackgroundColor: watchedValues.headerBackgroundColor,
                  headerTextColor: watchedValues.headerTextColor,
                  enableAudio: watchedValues.enableAudio,
                  enableFileUpload: watchedValues.enableFileUpload,
                  assistantIconUrl: watchedValues.assistantIconUrl,
                  enableMessageBuffer: watchedValues.enableMessageBuffer,
                  bufferDelaySeconds: watchedValues.bufferDelaySeconds,
                  enableHumanizedResponses: watchedValues.enableHumanizedResponses,
                  responseDelaySeconds: watchedValues.responseDelaySeconds,
                  maxResponseMessages: watchedValues.maxResponseMessages
                }}
                isPreview={true}
                onClose={() => setWidgetExpanded(false)}
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  const pageTitle = isEditMode 
    ? "Configurar Widget" 
    : assistantId 
      ? `Crear Widget - ${selectedAssistant?.name || 'Asistente'}` 
      : "Crear Widget";

  const pageDescription = isEditMode 
    ? "Modifique la configuración del widget de chat" 
    : assistantId 
      ? `Configure el widget de chat para el asistente ${selectedAssistant?.name || ''}`
      : "Configure un nuevo widget de chat para su asistente";

  // Early return if no client ID (error condition)
  if (!clientId) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600">Error: No se encontró información del cliente</p>
          <Button onClick={() => setLocation('/client-login')} className="mt-4">
            Volver al login
          </Button>
        </div>
      </div>
    );
  }

  // Loading state
  if (!client && clientId) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando configuración...</p>
        </div>
      </div>
    );
  }

  const content = (
    <div className="flex-1 flex flex-col bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 flex-shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (isAgencyView) {
                    setLocation(`/client/${clientId}/settings`);
                  } else {
                    setLocation('/client-assistants');
                  }
                }}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Button>

              <div className="flex items-center space-x-2">
                <Monitor className="h-5 w-5 text-blue-600" />
                <div>
                  <h1 className="text-lg font-semibold text-gray-900">{pageTitle}</h1>
                  <p className="text-sm text-gray-500">{pageDescription}</p>
                </div>
              </div>
            </div>

            {selectedAssistant && (
              <div className="flex items-center space-x-2">
                <Bot className="h-4 w-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-700">{selectedAssistant.name}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Configuration Panel */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5" />
                  Configuración del Widget
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                      <TabsList className={`grid w-full ${isAgencyView ? 'grid-cols-5' : 'grid-cols-5'}`}>
                        <TabsTrigger value="general">General</TabsTrigger>
                        <TabsTrigger value="tema">Tema</TabsTrigger>
                        <TabsTrigger value="ajustes">Ajustes</TabsTrigger>
                        {isAgencyView && <TabsTrigger value="cliente">Cliente</TabsTrigger>}
                        {!isAgencyView && <TabsTrigger value="canales">Canales</TabsTrigger>}
                        <TabsTrigger value="codigo">Código</TabsTrigger>
                      </TabsList>

                      {/* General Tab */}
                      <TabsContent value="general" className="space-y-4">
                        <div className="space-y-4">
                          <div className="flex items-center gap-2">
                            <Info className="h-4 w-4 text-gray-600" />
                            <h3 className="text-sm font-medium text-gray-900">Información General</h3>
                          </div>

                          <FormField
                            control={form.control}
                            name="assistantId"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Asistente</FormLabel>
                                {/* Si viene desde la configuración de un asistente específico o está en modo edición, mostrar info fija */}
                                {(assistantId || (isEditMode && selectedAssistant)) ? (
                                  <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg shadow-sm">
                                    <div className="flex items-center justify-between mb-2">
                                      <div className="flex items-center gap-3">
                                        {selectedAssistant?.logo && (
                                          <div className="relative">
                                            <img 
                                              src={selectedAssistant.logo} 
                                              alt={selectedAssistant.name} 
                                              className="w-8 h-8 rounded-full object-cover border-2 border-white shadow-sm"
                                            />
                                            <div className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-white ${selectedAssistant?.n8nWebhookUrl ? 'bg-green-500' : 'bg-red-500'}`} />
                                          </div>
                                        )}
                                        <div>
                                          <h4 className="font-semibold text-blue-900 text-base">{selectedAssistant?.name}</h4>
                                          <p className="text-sm text-blue-700">Cliente: {client?.name}</p>
                                        </div>
                                      </div>
                                      <div className="text-right">
                                        <div className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                                          selectedAssistant?.n8nWebhookUrl 
                                            ? 'bg-green-100 text-green-800' 
                                            : 'bg-red-100 text-red-800'
                                        }`}>
                                          <div className={`w-1.5 h-1.5 rounded-full ${selectedAssistant?.n8nWebhookUrl ? 'bg-green-500' : 'bg-red-500'}`} />
                                          {selectedAssistant?.n8nWebhookUrl ? 'Activo' : 'Sin webhook'}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="bg-white/70 rounded-md p-2 border border-blue-100">
                                      <p className="text-xs text-blue-600 font-medium">
                                        {isEditMode ? 'Editando widget para este asistente' : 'Configurando widget para este asistente'}
                                      </p>
                                    </div>
                                  </div>
                                ) : (
                                  // Selector normal para otros casos
                                  <Select 
                                    onValueChange={(value) => field.onChange(parseInt(value))}
                                    value={field.value ? field.value.toString() : ''}
                                  >
                                    <FormControl>
                                      <SelectTrigger>
                                        <SelectValue placeholder="Seleccione un asistente" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      {clientAssistants.length === 0 ? (
                                        <SelectItem value="no-assistants" disabled>
                                          No hay asistentes disponibles
                                        </SelectItem>
                                      ) : (
                                        clientAssistants.map((assistant: any) => (
                                          <SelectItem key={`assistant-${assistant.id}`} value={assistant.id.toString()}>
                                            <div className="flex items-center justify-between w-full">
                                              <div className="flex items-center gap-2">
                                                {assistant.logo && (
                                                  <img 
                                                    src={assistant.logo} 
                                                    alt={assistant.name} 
                                                    className="w-4 h-4 rounded object-cover"
                                                  />
                                                )}
                                                <span>{assistant.name}</span>
                                                <span className="text-xs text-gray-500">({assistant.clientName})</span>
                                              </div>
                                              <div className={`w-2 h-2 rounded-full ${assistant.n8nWebhookUrl ? 'bg-green-500' : 'bg-red-500'}`} />
                                            </div>
                                          </SelectItem>
                                        ))
                                      )}
                                    </SelectContent>
                                  </Select>
                                )}
                                {selectedAssistant && !selectedAssistant.n8nWebhookUrl && (
                                  <Alert className="mt-2">
                                    <AlertDescription className="text-sm">
                                      ⚠️ Este asistente no tiene un webhook configurado. Los mensajes no se enviarán.
                                    </AlertDescription>
                                  </Alert>
                                )}
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          {/* Webhook Information */}
                          {selectedAssistant && (
                            <div className="p-4 bg-gray-50 rounded-lg border space-y-3">
                              <div className="flex items-center gap-2">
                                <Globe className="h-4 w-4 text-gray-600" />
                                <h4 className="text-sm font-medium text-gray-900">Información del Webhook</h4>
                              </div>

                              <div className="space-y-2">
                                <Label className="text-xs text-gray-600">Webhook URL del Asistente</Label>
                                <div className="p-2 bg-white border rounded text-sm font-mono text-gray-700 break-all">
                                  {selectedAssistant.n8nWebhookUrl || "No configurado"}
                                </div>
                                {selectedAssistant.n8nWebhookUrl && (
                                  <div className="flex items-center gap-2 text-xs text-green-600">
                                    <CheckCircle className="h-3 w-3" />
                                    <span>Webhook configurado correctamente</span>
                                  </div>
                                )}
                                {!selectedAssistant.n8nWebhookUrl && (
                                  <div className="flex items-center gap-2 text-xs text-red-600">
                                    <XCircle className="h-3 w-3" />
                                    <span>Webhook no configurado</span>
                                  </div>
                                )}
                              </div>


                            </div>
                          )}

                          <FormField
                            control={form.control}
                            name="welcomeMessage"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Mensaje de Bienvenida</FormLabel>
                                <FormControl>
                                  <Textarea 
                                    placeholder="¡Hola! ¿Cómo puedo ayudarte hoy?"
                                    className="resize-none"
                                    rows={3}
                                    {...field}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="assistantSubtext"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Subtexto del Asistente</FormLabel>
                                <FormControl>
                                  <Input 
                                    placeholder="AI Agent"
                                    {...field}
                                  />
                                </FormControl>
                                <p className="text-xs text-gray-500">Texto que aparece debajo del nombre del asistente</p>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <div className="space-y-4">
                            <div className="flex items-center gap-2">
                              <Image className="h-4 w-4 text-gray-600" />
                              <h4 className="text-sm font-medium text-gray-900">Imágenes y Logos</h4>
                            </div>

                            <FormField
                              control={form.control}
                              name="logoUrl"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Logo del Header</FormLabel>
                                  <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handleImageUpload(e, 'logo', field.onChange)}
                                        disabled={uploadingImage === 'logo'}
                                        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50"
                                      />
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => field.onChange('')}
                                        disabled={uploadingImage === 'logo' || !field.value}
                                        className="whitespace-nowrap"
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </div>
                                    {uploadingImage === 'logo' && (
                                      <div className="flex items-center gap-2 text-sm text-blue-600">
                                        <Upload className="h-4 w-4 animate-spin" />
                                        <span>Subiendo imagen...</span>
                                      </div>
                                    )}
                                    {field.value && (
                                      <div className="flex items-center gap-2 p-2 bg-gray-50 rounded border">
                                        <img 
                                          src={field.value} 
                                          alt="Logo preview" 
                                          className="w-8 h-8 object-cover rounded"
                                        />
                                        <span className="text-xs text-gray-600 truncate flex-1">
                                          {field.value.split('/').pop()}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                  <p className="text-xs text-gray-500">
                                    Logo que aparece en el header del widget. <strong>Tamaño recomendado: 120x40px (formato PNG o SVG)</strong>
                                  </p>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="assistantIconUrl"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Icono del Asistente</FormLabel>
                                  <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handleImageUpload(e, 'assistant', field.onChange)}
                                        disabled={uploadingImage === 'assistant'}
                                        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50"
                                      />
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => field.onChange('')}
                                        disabled={uploadingImage === 'assistant' || !field.value}
                                        className="whitespace-nowrap"
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </div>
                                    {uploadingImage === 'assistant' && (
                                      <div className="flex items-center gap-2 text-sm text-blue-600">
                                        <Upload className="h-4 w-4 animate-spin" />
                                        <span>Subiendo imagen...</span>
                                      </div>
                                    )}
                                    {field.value && (
                                      <div className="flex items-center gap-2 p-2 bg-gray-50 rounded border">
                                        <img 
                                          src={field.value} 
                                          alt="Assistant icon preview" 
                                          className="w-8 h-8 object-cover rounded-full"
                                        />
                                        <span className="text-xs text-gray-600 truncate flex-1">
                                          {field.value.split('/').pop()}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                  <p className="text-xs text-gray-500">
                                    Icono que aparece en los mensajes del asistente. <strong>Tamaño recomendado: 32x32px (formato PNG, cuadrado)</strong>
                                  </p>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>


                        </div>
                      </TabsContent>

                      {/* Theme Tab */}
                      <TabsContent value="tema" className="space-y-4">
                        <div className="space-y-4">
                          <div className="flex items-center gap-2">
                            <Palette className="h-4 w-4 text-gray-600" />
                            <h3 className="text-sm font-medium text-gray-900">Personalización del Color</h3>
                          </div>

                          <FormField
                            control={form.control}
                            name="theme"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Tema de Color</FormLabel>
                                <div className="grid grid-cols-2 gap-3">
                                  {Object.entries(themeColors).map(([theme, colors]) => (
                                    <div
                                      key={theme}
                                      className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                                        field.value === theme 
                                          ? 'border-blue-500 bg-blue-50' 
                                          : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                      onClick={() => field.onChange(theme)}
                                    >
                                      <div className="flex items-center gap-2">
                                        <div 
                                          className="w-4 h-4 rounded-full"
                                          style={{ backgroundColor: colors.primary }}
                                        />
                                        <span className="text-sm font-medium capitalize">{theme}</span>
                                      </div>
                                      <div className="flex gap-1 mt-2">
                                        <div 
                                          className="w-6 h-2 rounded"
                                          style={{ backgroundColor: colors.primary }}
                                        />
                                        <div 
                                          className="w-6 h-2 rounded"
                                          style={{ backgroundColor: colors.secondary }}
                                        />
                                        <div 
                                          className="w-6 h-2 rounded"
                                          style={{ backgroundColor: colors.accent }}
                                        />
                                      </div>
                                    </div>
                                  ))}

                                  {/* Custom color option */}
                                  <div
                                    className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                                      field.value === 'custom' 
                                        ? 'border-blue-500 bg-blue-50' 
                                        : 'border-gray-200 hover:border-gray-300'
                                    }`}
                                    onClick={() => field.onChange('custom')}
                                  >
                                    <div className="flex items-center gap-2">
                                      <div 
                                        className="w-4 h-4 rounded-full border-2 border-gray-300"
                                        style={{ backgroundColor: watchedValues.customColor || '#3B82F6' }}
                                      />
                                      <span className="text-sm font-medium">Personalizado</span>
                                    </div>
                                    <div className="text-xs text-gray-500 mt-1">Tu color personalizado</div>
                                  </div>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          {watchedValues.theme === 'custom' && (
                            <FormField
                              control={form.control}
                              name="customColor"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Color Personalizado</FormLabel>
                                  <div className="flex items-center gap-2">
                                    <FormControl>
                                      <input
                                        type="color"
                                        value={field.value || '#3B82F6'}
                                        onChange={field.onChange}
                                        className="w-12 h-10 rounded border border-gray-300 cursor-pointer"
                                      />
                                    </FormControl>
                                    <FormControl>
                                      <Input
                                        placeholder="#3B82F6"
                                        value={field.value || ''}
                                        onChange={field.onChange}
                                        className="flex-1"
                                      />
                                    </FormControl>
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          )}

                          <div className="grid grid-cols-2 gap-4">
                            <FormField
                              control={form.control}
                              name="headerBackgroundColor"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Color de Fondo del Header</FormLabel>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="color"
                                      value={field.value || (watchedValues.theme === 'custom' ? watchedValues.customColor : themeColors[watchedValues.theme as keyof typeof themeColors]?.primary) || '#3B82F6'}
                                      onChange={field.onChange}
                                      className="w-12 h-10 rounded border border-gray-300 cursor-pointer"
                                    />
                                    <FormControl>
                                      <Input
                                        placeholder="Por defecto del tema"
                                        value={field.value || ''}
                                        onChange={field.onChange}
                                        className="flex-1"
                                      />
                                    </FormControl>
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="headerTextColor"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Color del Texto del Header</FormLabel>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="color"
                                      value={field.value || '#ffffff'}
                                      onChange={field.onChange}
                                      className="w-12 h-10 rounded border border-gray-300 cursor-pointer"
                                    />
                                    <FormControl>
                                      <Input
                                        placeholder="#ffffff"
                                        value={field.value || ''}
                                        onChange={field.onChange}
                                        className="flex-1"
                                      />
                                    </FormControl>
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>
                        </div>
                      </TabsContent>

                      {/* Settings Tab */}
                      <TabsContent value="ajustes" className="space-y-4">
                        <div className="space-y-6">
                          <div className="space-y-4">
                            <div className="flex items-center gap-2">
                              <Monitor className="h-4 w-4 text-gray-600" />
                              <h3 className="text-sm font-medium text-gray-900">Ajustes de Visualización</h3>
                            </div>

                            <FormField
                              control={form.control}
                              name="position"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Posición del Widget</FormLabel>
                                  <div className="grid grid-cols-2 gap-3">
                                    <div
                                      className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                                        field.value === 'bottom-left' 
                                          ? 'border-blue-500 bg-blue-50' 
                                          : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                      onClick={() => field.onChange('bottom-left')}
                                    >
                                      <div className="text-sm font-medium">Inferior Izquierda</div>
                                      <div className="text-xs text-gray-500 mt-1">Posición alternativa</div>
                                    </div>
                                    <div
                                      className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                                        field.value === 'bottom-right' 
                                          ? 'border-blue-500 bg-blue-50' 
                                          : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                      onClick={() => field.onChange('bottom-right')}
                                    >
                                      <div className="text-sm font-medium">Inferior Derecha</div>
                                      <div className="text-xs text-gray-500 mt-1">Posición estándar</div>
                                    </div>
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name="size"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Tamaño del Widget</FormLabel>
                                  <div className="grid grid-cols-3 gap-3">
                                    {Object.entries(sizeConfigs).map(([size, config]) => (
                                      <div
                                        key={size}
                                        className={`p-3 rounded-lg border-2 cursor-pointer transition-all ${
                                          field.value === size 
                                            ? 'border-blue-500 bg-blue-50' 
                                            : 'border-gray-200 hover:border-gray-300'
                                        }`}
                                        onClick={() => field.onChange(size)}
                                      >
                                        <div className="flex items-center justify-center mb-2">
                                          {size === 'small' && <Smartphone className="h-5 w-5 text-gray-600" />}
                                          {size === 'medium' && <Tablet className="h-5 w-5 text-gray-600" />}
                                          {size === 'large' && <Laptop className="h-5 w-5 text-gray-600" />}
                                        </div>
                                        <div className="text-sm font-medium capitalize text-center">{size}</div>
                                        <div className="text-xs text-gray-500 text-center mt-1">
                                          {config.width} × {config.height}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                          </div>

                          <Separator />

                          <div className="space-y-4">
                            <div className="flex items-center gap-2">
                              <Settings className="h-4 w-4 text-gray-600" />
                              <h3 className="text-sm font-medium text-gray-900">Funcionalidades</h3>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                              <FormField
                                control={form.control}
                               name="enableAudio"
                                render={({ field }) => (
                                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                    <div className="space-y-0.5">
                                      <FormLabel className="text-sm font-medium">
                                        Habilitar Audio
                                      </FormLabel>
                                      <div className="flex items-center gap-1">
                                        <Mic className="h-3 w-3 text-gray-500" />
                                        <span className="text-xs text-gray-500">Mensajes de voz</span>
                                      </div>
                                    </div>
                                    <FormControl>
                                      <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                      />
                                    </FormControl>
                                  </FormItem>
                                )}
                              />

                              <FormField
                                control={form.control}
                                name="enableFileUpload"
                                render={({ field }) => (
                                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                    <div className="space-y-0.5">
                                      <FormLabel className="text-sm font-medium">
                                        Habilitar Archivos
                                      </FormLabel>
                                      <div className="flex items-center gap-1">
                                        <Paperclip className="h-3 w-3 text-gray-500" />
                                        <span className="text-xs text-gray-500">Adjuntar documentos</span>
                                      </div>
                                    </div>
                                    <FormControl>
                                      <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                      />
                                    </FormControl>
                                  </FormItem>
                                )}
                              />
                            </div>
                          </div>

                          <Separator />

                          <div className="space-y-4">
                            <div className="flex items-center gap-2">
                              <MessageSquare className="h-4 w-4 text-gray-600" />
                              <h3 className="text-sm font-medium text-gray-900">Mensajería</h3>
                            </div>

                            <FormField
                              control={form.control}
                              name="enableMessageBuffer"
                              render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                  <div className="space-y-0.5">
                                    <FormLabel className="text-sm font-medium">
                                      Buffer de mensajes salientes
                                    </FormLabel>
                                    <div className="flex items-start gap-1">
                                      <Clock className="h-3 w-3 text-gray-500 mt-0.5" />
                                      <div className="text-xs text-gray-500">
                                        Agrupa múltiples mensajes consecutivos antes de enviarlos
                                      </div>
                                    </div>
                                  </div>
                                  <FormControl>
                                    <Switch
                                      checked={field.value}
                                      onCheckedChange={field.onChange}
                                    />
                                  </FormControl>
                                </FormItem>
                              )}
                            />

                            {/* Buffer delay configuration */}
                            {watchedValues.enableMessageBuffer && (
                              <FormField
                                control={form.control}
                                name="bufferDelaySeconds"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Tiempo de espera del buffer (segundos)</FormLabel>
                                    <div className="flex items-center gap-3">
                                      <FormControl>
                                        <Input
                                          type="number"
                                          min={3}
                                          max={30}
                                          value={field.value}
                                          onChange={(e) => field.onChange(parseInt(e.target.value) || 5)}
                                          className="w-20"
                                        />
                                      </FormControl>
                                      <div className="text-xs text-gray-500 flex-1">
                                        Los mensajes se agruparán durante este tiempo antes de enviarlos. 
                                        Mínimo 3 segundos, máximo 30 segundos.
                                      </div>
                                    </div>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            )}
                          </div>

                          <Separator />

                          {/* Humanized Responses Section */}
                          <div className="space-y-4">
                            <div className="flex items-center gap-2">
                              <MessageSquare className="h-4 w-4 text-gray-600" />
                              <h3 className="text-sm font-medium text-gray-900">Respuestas Humanizadas</h3>
                            </div>

                            <FormField
                              control={form.control}
                              name="enableHumanizedResponses"
                              render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                  <div className="space-y-0.5">
                                    <FormLabel className="text-sm font-medium">
                                      Respuestas humanizadas
                                    </FormLabel>
                                    <div className="flex items-start gap-1">
                                      <Users className="h-3 w-3 text-gray-500 mt-0.5" />
                                      <div className="text-xs text-gray-500">
                                        Divide las respuestas largas (&gt;500 caracteres) en múltiples mensajes para simular conversación humana
                                      </div>
                                    </div>
                                  </div>
                                  <FormControl>
                                    <Switch
                                      checked={field.value}
                                      onCheckedChange={field.onChange}
                                    />
                                  </FormControl>
                                </FormItem>
                              )}
                            />

                            {/* Response delay configuration */}
                            {watchedValues.enableHumanizedResponses && (
                              <>
                                <FormField
                                  control={form.control}
                                  name="responseDelaySeconds"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Intervalo entre mensajes (segundos)</FormLabel>
                                      <div className="flex items-center gap-3">
                                        <FormControl>
                                          <Input
                                            type="number"
                                            min={1}
                                            max={10}
                                            value={field.value}
                                            onChange={(e) => field.onChange(parseInt(e.target.value) || 2)}
                                            className="w-20"
                                          />
                                        </FormControl>
                                        <div className="text-xs text-gray-500 flex-1">
                                          Tiempo de espera entre cada mensaje para simular escritura humana.
                                          Mínimo 1 segundo, máximo 10 segundos.
                                        </div>
                                      </div>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />

                                <FormField
                                  control={form.control}
                                  name="maxResponseMessages"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Máximo de mensajes por respuesta</FormLabel>
                                      <div className="flex items-center gap-3">
                                        <FormControl>
                                          <Input
                                            type="number"
                                            min={1}
                                            max={6}
                                            value={field.value}
                                            onChange={(e) => field.onChange(parseInt(e.target.value) || 4)}
                                            className="w-20"
                                          />
                                        </FormControl>
                                        <div className="text-xs text-gray-500 flex-1">
                                          Número máximo de mensajes en que se puede dividir una respuesta.
                                          Mínimo 1, máximo 6 mensajes.
                                        </div>
                                      </div>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </>
                            )}
                          </div>

                          <Separator />

                          <div className="space-y-4">
                            <FormField
                              control={form.control}
                              name="showPoweredBy"
                              render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                  <div className="space-y-0.5">
                                    <FormLabel className="text-sm font-medium">
                                      Mostrar "Powered by"
                                    </FormLabel>
                                    <span className="text-xs text-gray-500">
                                      Mostrar el footer con branding en el widget
                                    </span>
                                  </div>
                                  <FormControl>
                                    <Switch
                                      checked={field.value}
                                      onCheckedChange={field.onChange}
                                    />
                                  </FormControl>
                                </FormItem>
                              )}
                            />

                            {/* Campos condicionales para "Powered by" */}
                            {watchedValues.showPoweredBy && (
                              <div className="grid grid-cols-2 gap-4">
                                <FormField
                                  control={form.control}
                                  name="poweredByText"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Texto "Powered by"</FormLabel>
                                      <FormControl>
                                        <Input 
                                          placeholder="Powered by"
                                          {...field}
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />

                                <FormField
                                  control={form.control}
                                  name="brandName"
                                  render={({ field }) => (
                                    <FormItem>
                                      <FormLabel>Nombre de la Marca</FormLabel>
                                      <FormControl>
                                        <Input 
                                          placeholder="AI Assistant"
                                          {...field}
                                        />
                                      </FormControl>
                                      <FormMessage />
                                    </FormItem>
                                  )}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </TabsContent>

                      {/* Cliente Tab - Solo visible para Agencias */}
                      {isAgencyView && (
                        <TabsContent value="cliente" className="space-y-4">
                          <div className="space-y-6">
                            <div className="flex items-center gap-2">
                              <Users className="h-4 w-4 text-gray-600" />
                              <h3 className="text-sm font-medium text-gray-900">Permisos del Cliente</h3>
                            </div>
                            <p className="text-sm text-gray-600">
                              Controla qué opciones de configuración puede modificar el cliente desde su dashboard.
                            </p>

                            <div className="space-y-4">
                              {/* Configuración General */}
                              <Card>
                                <CardHeader className="pb-3">
                                  <CardTitle className="text-sm">Configuración General</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Mensaje de bienvenida</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente modificar el mensaje de bienvenida</p>
                                    </div>
                                    <Switch />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Subtexto del asistente</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente cambiar el subtexto que aparece debajo del nombre</p>
                                    </div>
                                    <Switch />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Logotipo del asistente</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente subir y cambiar el logo del asistente</p>
                                    </div>
                                    <Switch />
                                  </div>
                                </CardContent>
                              </Card>

                              {/* Configuración de Tema */}
                              <Card>
                                <CardHeader className="pb-3">
                                  <CardTitle className="text-sm">Configuración de Tema</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Esquema de colores</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente cambiar los colores del widget</p>
                                    </div>
                                    <Switch />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Posición del widget</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente cambiar la posición del widget en su sitio</p>
                                    </div>
                                    <Switch />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Tamaño del widget</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente ajustar el tamaño del widget</p>
                                    </div>
                                    <Switch />
                                  </div>
                                </CardContent>
                              </Card>

                              {/* Configuración de FuncionalidadesCard>
                                <CardHeader className="pb-3">
                                  <CardTitle className="text-sm">Funcionalidades</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Respuestas humanizadas</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente activar/desactivar respuestas humanizadas</p>
                                    </div>
                                    <Switch />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Carga de archivos</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente activar/desactivar la función de carga de archivos</p>
                                    </div>
                                    <Switch />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="space-y-1">
                                      <p className="text-sm font-medium">Grabación de audio</p>
                                      <p className="text-xs text-gray-500">Permitir al cliente activar/desactivar la grabación de voz</p>
                                    </div>
                                    <Switch />
                                  </div>
                                </CardContent>
                              </Card>

                              {/* Nota informativa */}
                              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5" />
                                  <div className="text-sm text-amber-800">
                                    <p className="font-medium mb-1">Importante:</p>
                                    <p>Los cambios en estos permisos afectarán inmediatamente lo que el cliente puede ver y modificar en su dashboard. Las configuraciones que desactives aquí no serán visibles para el cliente.</p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </TabsContent>
                      )}

                      {/* Canales Tab - Solo visible para Clientes */}
                      {!isAgencyView && (
                        <TabsContent value="canales" className="space-y-4">
                        <div className="space-y-6">
                          <div className="flex items-center gap-2">
                            <Share2 className="h-4 w-4 text-gray-600" />
                            <h3 className="text-sm font-medium text-gray-900">Integración con Redes Sociales</h3>
                          </div>

                          <div className="space-y-4">
                            {/* Facebook/Meta Integration */}
                            <Card className="border-blue-200">
                              <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-sm">
                                  <Facebook className="h-4 w-4 text-blue-600" />
                                  Facebook Messenger
                                </CardTitle>
                              </CardHeader>
                              <CardContent className="space-y-4">
                                <div className="space-y-4">
                                  <div className="space-y-1">
                                    <p className="text-sm text-gray-700">Conecta tu asistente con Facebook Messenger usando Meta Graph API</p>
                                    <p className="text-xs text-gray-500">Responde automáticamente a mensajes en tu página de Facebook con integración oficial de META</p>
                                  </div>

                                  {/* Facebook Messenger Integration Component */}
                                  <FacebookMessengerIntegration assistantId={selectedAssistant?.id || 0} />

                                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                                    <div className="flex items-start gap-2">
                                      <CheckCircle className="h-4 w-4 text-blue-600 mt-0.5" />
                                      <div className="text-xs text-blue-800">
                                        <p className="font-medium mb-2">Funcionalidades incluidas:</p>
                                        <ul className="space-y-1 text-blue-700">
                                          <li>• Respuestas automáticas con IA</li>
                                          <li>• Procesamiento de imágenes y audio</li>
                                          <li>• Integración con N8N webhooks</li>
                                          <li>• Control humano en tiempo real</li>
                                          <li>• Historial de conversaciones</li>
                                          <li>• API oficial de META Graph API</li>
                                        </ul>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                                    <div className="flex items-start gap-2">
                                      <Info className="h-4 w-4 text-amber-600 mt-0.5" />
                                      <div className="text-xs text-amber-800">
                                        <p className="font-medium mb-1">Requisitos para configurar:</p>
                                        <ul className="space-y-1 text-amber-700">
                                          <li>• Página de Facebook Business verificada</li>
                                          <li>• Meta for Developers app configurada</li>
                                          <li>• Permisos pages_messaging aprobados</li>
                                          <li>• Webhook verificado por Meta</li>
                                        </ul>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>

                            {/* Instagram Integration */}
                            <Card className="border-pink-200">
                              <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-sm">
                                  <Instagram className="h-4 w-4 text-pink-600" />
                                  Instagram Direct
                                </CardTitle>
                              </CardHeader>
                              <CardContent className="space-y-4">
                                <div className="space-y-4">
                                  <div className="space-y-1">
                                    <p className="text-sm text-gray-700">Conecta tu asistente con Instagram Direct Messages usando Meta Graph API</p>
                                    <p className="text-xs text-gray-500">Responde automáticamente a mensajes directos en Instagram con integración oficial de META</p>
                                  </div>

                                  {/* Instagram Direct Integration Component */}
                                  <InstagramDirectIntegration assistantId={selectedAssistant?.id || 0} />

                                  <div className="bg-pink-50 border border-pink-200 rounded-lg p-4">
                                    <div className="flex items-start gap-2">
                                      <CheckCircle className="h-4 w-4 text-pink-600 mt-0.5" />
                                      <div className="text-xs text-pink-800">
                                        <p className="font-medium mb-2">Funcionalidades incluidas:</p>
                                        <ul className="space-y-1 text-pink-700">
                                          <li>• Respuestas automáticas con IA</li>
                                          <li>• Procesamiento de imágenes y multimedia</li>
                                          <li>• Integración con N8N webhooks</li>
                                          <li>• Control humano en tiempo real</li>
                                          <li>• Historial de conversaciones</li>
                                          <li>• API oficial de Instagram Graph API</li>
                                        </ul>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                                    <div className="flex items-start gap-2">
                                      <Info className="h-4 w-4 text-amber-600 mt-0.5" />
                                      <div className="text-xs text-amber-800">
                                        <p className="font-medium mb-1">Requisitos para configurar:</p>
                                        <ul className="space-y-1 text-amber-700">
                                          <li>• Instagram Business Account</li>
                                          <li>• Meta for Developers app configurada</li>
                                          <li>• Permisos instagram_basic aprobados</li>
                                          <li>• Webhook verificado por Meta</li>
                                        </ul>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>

                            {/* WhatsApp Business API Coexistence */}
                            <Card className="border-blue-200">
                              <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-sm">
                                  <MessageCircle className="h-4 w-4 text-blue-600" />
                                  WhatsApp Business API (Coexistence)
                                </CardTitle>
                              </CardHeader>
                              <CardContent className="space-y-4">
                                <div className="space-y-4">
                                  <div className="space-y-1">
                                    <p className="text-sm text-gray-700">Conecta tu número de WhatsApp Business existente usando Meta Business API oficial</p>
                                    <p className="text-xs text-gray-500">Integración oficial de META que permite usar tanto la app de WhatsApp Business como esta plataforma simultáneamente</p>
                                  </div>

                                  {/* WhatsApp Coexistence Integration Component */}
                                  <WhatsAppCoexistenceIntegration assistantId={selectedAssistant?.id || 0} />

                                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                                    <div className="flex items-start gap-2">
                                      <CheckCircle className="h-4 w-4 text-blue-600 mt-0.5" />
                                      <div className="text-xs text-blue-800">
                                        <p className="font-medium mb-2">Ventajas de Coexistence:</p>
                                        <ul className="space-y-1 text-blue-700">
                                          <li>• Usa tanto WhatsApp Business app como esta plataforma</li>
                                          <li>• Conversaciones sincronizadas automáticamente</li>
                                          <li>• API oficial de META (más estable y confiable)</li>
                                          <li>• Conserva todo tu historial de conversaciones</li>
                                          <li>• Sin necesidad de cambiar números</li>
                                          <li>• Soporte completo de multimedia y funciones avanzadas</li>
                                        </ul>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                                    <div className="flex items-start gap-2">
                                      <Info className="h-4 w-4 text-amber-600 mt-0.5" />
                                      <div className="text-xs text-amber-800">
                                        <p className="font-medium mb-1">Requisitos para configurar:</p>
                                        <ul className="space-y-1 text-amber-700">
                                          <li>• Meta Business Manager verificada</li>
                                          <li>• App en Meta for Developers</li>
                                          <li>• WhatsApp Business app versión 2.24.17+</li>
                                          <li>• Empresa registrada en país compatible</li>
                                        </ul>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>

                            {/* WhatsApp Integration with Evolution API */}
                            <Card className="border-green-200">
                              <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-sm">
                                  <MessageCircle className="h-4 w-4 text-green-600" />
                                  WhatsApp con Evolution API
                                </CardTitle>
                              </CardHeader>
                              <CardContent className="space-y-4">
                                <div className="space-y-4">
                                  <div className="space-y-1">
                                    <p className="text-sm text-gray-700">Conecta tu asistente con WhatsApp usando Evolution API</p>
                                    <p className="text-xs text-gray-500">Integración open source y fácil de configurar con todas las funcionalidades avanzadas (buffer de mensajes, respuestas humanizadas, etc.)</p>
                                  </div>

                                  {/* WhatsApp Status Check */}
                                  <EvolutionWhatsAppIntegration assistantId={selectedAssistant?.id} isClientView={!isAgencyView} />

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
                                        </ul>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                                    <div className="flex items-start gap-2">
                                      <Info className="h-4 w-4 text-blue-600 mt-0.5" />
                                      <div className="text-xs text-blue-800">
                                        <p className="font-medium mb-1">Proceso de configuración:</p>
                                        <ol className="space-y-1 text-blue-700 list-decimal list-inside">
                                          <li>Haz clic en "Configurar WhatsApp con Evolution API"</li>
                                          <li>Ingresa la URL de tu servidor Evolution API</li>
                                          <li>Proporciona tu API Key de Evolution</li>
                                          <li>Escanea el código QR con WhatsApp</li>
                                          <li>¡Listo! Tu asistente estará disponible en WhatsApp</li>
                                        </ol>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          </div>

                          <Alert>
                            <Info className="h-4 w-4" />
                            <AlertDescription className="text-sm">
                              Las integraciones con redes sociales están en desarrollo. Una vez configuradas, 
                              tu asistente podrá responder automáticamente en múltiples plataformas usando la misma 
                              configuración de N8N.
                            </AlertDescription>
                          </Alert>
                        </div>
                        </TabsContent>
                      )}

                      {/* Code Tab */}
                      <TabsContent value="codigo" className="space-y-4">
                        <div className="space-y-6">
                          <div className="flex items-center gap-2">
                            <Code className="h-4 w-4 text-gray-600" />
                            <h3 className="text-sm font-medium text-gray-900">Código para Insertar</h3>
                          </div>

                          <div className="space-y-3">
                            <Label>Código HTML para insertar en su sitio web</Label>
                            <div className="relative">
                              <pre className="bg-gray-900 text-green-400 p-4 rounded-lg text-sm overflow-x-auto">
                                <code>{generateEmbedCode()}</code>
                              </pre>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="absolute top-2 right-2"
                                onClick={() => copyToClipboard(generateEmbedCode())}
                              >
                                {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                              </Button>
                            </div>
                            <p className="text-xs text-gray-500">
                              Copie y pegue este código en su sitio web antes de la etiqueta &lt;/body&gt;
                            </p>
                          </div>

                          <Separator />

                          {/* Public Link Section */}
                          <div className="space-y-3">
                            <div className="flex items-center gap-2">
                              <Globe className="h-4 w-4 text-blue-600" />
                              <Label className="text-sm font-medium text-gray-900">Enlace Público del Widget</Label>
                            </div>
                            <p className="text-sm text-gray-600">
                              Comparte este enlace para que otros puedan probar el widget directamente
                            </p>
                            <div className="relative">
                              <Input
                                value={`${window.location.origin}/widget-demo/${selectedAssistant?.id || 'preview'}`}
                                readOnly
                                className="pr-20 bg-gray-50 font-mono text-sm"
                              />
                              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    const url = `${window.location.origin}/widget-demo/${selectedAssistant?.id || 'preview'}`;
                                    copyToClipboard(url);
                                    toast({
                                      title: "Enlace copiado",
                                      description: "El enlace público ha sido copiado al portapapeles."
                                    });
                                  }}
                                  className="h-7 w-7 p-0"
                                >
                                  {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    const url = `${window.location.origin}/widget-demo/${selectedAssistant?.id || 'preview'}`;
                                    window.open(url, '_blank');
                                  }}
                                  className="h-7 w-7 p-0"
                                  title="Abrir en nueva ventana"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                              <div className="flex items-start gap-2">
                                <Info className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                                <div className="text-sm text-blue-800">
                                  <p className="font-medium">Características del enlace público:</p>
                                  <ul className="mt-1 space-y-1 text-xs">
                                    <li>• Permite probar el widget sin instalación</li>
                                    <li>• Ideal para demostrar funcionalidad a clientes</li>
                                    <li>• Se actualiza automáticamente con los cambios de configuración</li>
                                    <li>• Funciona con todas las funcionalidades del widget</li>
                                  </ul>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </TabsContent>
                    </Tabs>

                    <Separator />

                    {/* Submit Button */}
                    <div className="flex justify-end gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          if (isAgencyView) {
                            setLocation(`/client/${clientId}/settings`);
                          } else {
                            setLocation('/client-assistants');
                          }
                        }}
                      >
                        Cancelar
                      </Button>
                      <Button 
                        type="submit"
                        disabled={saveWidget.isPending}
                        className="flex items-center gap-2"
                      >
                        <Save className="h-4 w-4" />
                        {saveWidget.isPending ? 'Guardando...' : (isEditMode ? 'Actualizar Widget' : 'Crear Widget')}
                      </Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          {/* Preview Panel */}
          <div className="self-start">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5" />
                  Vista Previa del Widget
                </CardTitle>
              </CardHeader>
              <CardContent className="p-2">
                <WidgetPreview />
              </CardContent>
            </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // Return with or without sidebar based on view type
  if (isAgencyView) {
    return content;
  } else {
    return (
      <div className="flex h-screen bg-gray-50">
        <ClientSidebar agency={client?.agency} client={client} />
        {content}
      </div>
    );
  }
}