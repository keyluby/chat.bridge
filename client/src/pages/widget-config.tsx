import { useState, useEffect } from "react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { insertWidgetSchema } from "@shared/schema";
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
  Check
} from "lucide-react";

const AGENCY_ID = 1;

// Widget configuration schema
const widgetConfigSchema = z.object({
  assistantId: z.number().min(1, "Debe seleccionar un asistente"),
  theme: z.enum(["blue", "green", "orange", "purple"]).default("blue"),
  position: z.enum(["bottom-right", "bottom-left"]).default("bottom-right"),
  size: z.enum(["small", "medium", "large"]).default("medium"),
  welcomeMessage: z.string().min(1, "El mensaje de bienvenida es requerido"),
  isActive: z.boolean().default(true)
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

export default function WidgetConfig() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const assistantId = params.assistantId ? parseInt(params.assistantId) : null;
  const isEditMode = !!params.id;
  const widgetId = params.id ? parseInt(params.id) : null;
  
  const [activeTab, setActiveTab] = useState("general");
  const [copiedCode, setCopiedCode] = useState(false);

  const form = useForm<WidgetConfigData>({
    resolver: zodResolver(widgetConfigSchema),
    defaultValues: {
      assistantId: assistantId || 0,
      theme: "blue",
      position: "bottom-right",
      size: "medium",
      welcomeMessage: "¡Hola! ¿Cómo puedo ayudarte hoy?",
      isActive: true
    }
  });

  // Fetch assistants for selection
  const { data: clients = [] } = useQuery({
    queryKey: [`/api/agencies/${AGENCY_ID}/clients`],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients`);
      if (!response.ok) throw new Error('Error al cargar clientes');
      return response.json();
    }
  });

  // Flatten assistants from all clients
  const assistants = clients.flatMap(client => 
    client.assistants.map(assistant => ({
      ...assistant,
      clientName: client.name,
      clientId: client.id
    }))
  );

  // Fetch existing widget data if editing
  const { data: existingWidget, isLoading: loadingWidget } = useQuery({
    queryKey: [`/api/widgets/${widgetId}`],
    queryFn: async () => {
      const response = await fetch(`/api/widgets/${widgetId}`);
      if (!response.ok) throw new Error('Error al cargar el widget');
      const data = await response.json();
      
      // Update form with fetched data
      const formData = {
        assistantId: data.assistantId || 0,
        theme: data.theme || 'blue',
        position: data.position || 'bottom-right',
        size: data.size || 'medium',
        welcomeMessage: data.welcomeMessage || '¡Hola! ¿Cómo puedo ayudarte hoy?',
        isActive: data.isActive !== undefined ? data.isActive : true
      };
      
      form.reset(formData);
      return data;
    },
    enabled: isEditMode && !!widgetId
  });

  // Fetch widget by assistant if creating new
  const { data: existingWidgetByAssistant } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/widget`],
    queryFn: async () => {
      try {
        const response = await fetch(`/api/assistants/${assistantId}/widget`);
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Error al cargar el widget');
        return response.json();
      } catch (error) {
        console.log('No existing widget found for assistant', assistantId);
        return null;
      }
    },
    enabled: !isEditMode && !!assistantId,
    retry: false
  });

  // Watch form values for preview
  const watchedValues = form.watch();
  const selectedAssistant = assistants.find(a => a.id === watchedValues.assistantId);

  // Save widget mutation
  const saveWidget = useMutation({
    mutationFn: async (data: WidgetConfigData) => {
      const url = isEditMode ? `/api/widgets/${widgetId}` : '/api/widgets';
      const method = isEditMode ? 'PUT' : 'POST';
      
      const widgetData = {
        ...data,
        configuration: {
          theme: data.theme,
          position: data.position,
          size: data.size,
          welcomeMessage: data.welcomeMessage
        }
      };
      
      const response = await apiRequest(method, url, widgetData);
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.clear();
      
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
      toast({
        title: "Error",
        description: "No se pudo guardar el widget. Intenta nuevamente.",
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
    const theme = themeColors[watchedValues.theme];
    const sizeConfig = sizeConfigs[watchedValues.size];
    
    return (
      <div className="relative bg-gray-100 rounded-lg p-4 min-h-[400px] overflow-hidden">
        <div className="text-center text-sm text-gray-500 mb-4">
          Vista previa del widget
        </div>
        
        <div 
          className="absolute bottom-4 shadow-lg rounded-lg overflow-hidden"
          style={{
            width: sizeConfig.width,
            height: sizeConfig.height,
            right: watchedValues.position === 'bottom-right' ? '16px' : 'auto',
            left: watchedValues.position === 'bottom-left' ? '16px' : 'auto'
          }}
        >
          {/* Widget Header */}
          <div 
            className="p-3 text-white flex items-center gap-3"
            style={{ backgroundColor: theme.primary }}
          >
            <div className="w-8 h-8 rounded-full bg-white bg-opacity-20 flex items-center justify-center">
              {selectedAssistant?.logo ? (
                <img 
                  src={selectedAssistant.logo} 
                  alt="Assistant" 
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <Bot className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="font-medium text-sm">
                {selectedAssistant?.name || 'Asistente'}
              </div>
              <div className="text-xs opacity-90">
                Estamos para servirte!
              </div>
            </div>
          </div>
          
          {/* Widget Content */}
          <div className="bg-white p-4 flex-1 h-full">
            <div className="space-y-3">
              {/* Welcome Message */}
              <div className="flex items-start gap-2">
                <div 
                  className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs"
                  style={{ backgroundColor: theme.primary }}
                >
                  <Bot className="w-3 h-3" />
                </div>
                <div 
                  className="p-2 rounded-lg text-sm max-w-xs"
                  style={{ backgroundColor: theme.secondary }}
                >
                  {watchedValues.welcomeMessage}
                </div>
              </div>
              
              {/* Sample conversation */}
              <div className="flex items-start gap-2">
                <div className="w-6 h-6 rounded-full bg-gray-300 flex items-center justify-center text-xs">
                  U
                </div>
                <div className="p-2 rounded-lg text-sm max-w-xs bg-gray-100">
                  Hola, necesito ayuda con mi pedido
                </div>
              </div>
              
              <div className="flex items-start gap-2">
                <div 
                  className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs"
                  style={{ backgroundColor: theme.primary }}
                >
                  <Bot className="w-3 h-3" />
                </div>
                <div 
                  className="p-2 rounded-lg text-sm max-w-xs"
                  style={{ backgroundColor: theme.secondary }}
                >
                  ¡Por supuesto! Estaré encantado de ayudarte con tu pedido. ¿Podrías proporcionarme tu número de pedido?
                </div>
              </div>
            </div>
            
            {/* Input area */}
            <div className="absolute bottom-4 left-4 right-4">
              <div className="flex items-center gap-2 p-2 border rounded-lg bg-white">
                <Input
                  placeholder="Escribe tu mensaje..."
                  className="flex-1 border-none shadow-none p-0 text-sm"
                  disabled
                />
                <Button
                  size="sm"
                  style={{ backgroundColor: theme.primary }}
                  className="text-white"
                  disabled
                >
                  <MessageSquare className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const pageTitle = isEditMode ? "Configurar Widget" : "Crear Widget";
  const pageDescription = isEditMode ? "Modifique la configuración del widget de chat" : "Configure un nuevo widget de chat para su asistente";

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation(selectedAssistant ? `/assistant/${selectedAssistant.id}/configure` : '/assistants')}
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
                      <TabsList className="grid w-full grid-cols-4">
                        <TabsTrigger value="general">General</TabsTrigger>
                        <TabsTrigger value="tema">Tema</TabsTrigger>
                        <TabsTrigger value="ajustes">Ajustes</TabsTrigger>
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
                                    {assistants.map((assistant) => (
                                      <SelectItem key={assistant.id} value={assistant.id.toString()}>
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
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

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
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </TabsContent>
                      
                      {/* Settings Tab */}
                      <TabsContent value="ajustes" className="space-y-4">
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
                                      field.value === 'bottom-right' 
                                        ? 'border-blue-500 bg-blue-50' 
                                        : 'border-gray-200 hover:border-gray-300'
                                    }`}
                                    onClick={() => field.onChange('bottom-right')}
                                  >
                                    <div className="text-sm font-medium">Inferior Derecha</div>
                                    <div className="text-xs text-gray-500 mt-1">Posición estándar</div>
                                  </div>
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
                      </TabsContent>
                      
                      {/* Code Tab */}
                      <TabsContent value="codigo" className="space-y-4">
                        <div className="space-y-4">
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
                        </div>
                      </TabsContent>
                    </Tabs>
                    
                    <Separator />
                    
                    {/* Submit Button */}
                    <div className="flex justify-end gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setLocation(selectedAssistant ? `/assistant/${selectedAssistant.id}/configure` : '/assistants')}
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
          <div>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5" />
                  Vista Previa
                </CardTitle>
              </CardHeader>
              <CardContent>
                <WidgetPreview />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}