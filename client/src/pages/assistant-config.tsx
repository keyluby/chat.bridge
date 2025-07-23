import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { insertAssistantSchema, type InsertAssistant } from "@shared/schema";
import { 
  Bot, 
  Save, 
  ArrowLeft,
  Upload,
  TestTube,
  CheckCircle,
  XCircle,
  MessageSquare,
  Send,
  Info,
  Building2,
  Globe,
  Zap,
  Eye,
  EyeOff,
  Monitor,
  Settings
} from "lucide-react";

const AGENCY_ID = 1;

// Form validation schema
const assistantFormSchema = insertAssistantSchema.extend({
  clientId: z.number().optional(), // Client association is managed from client configuration
  name: z.string().min(1, "El nombre es requerido"),
  n8nWebhookUrl: z.string().min(1, "La URL del webhook es requerida").url("Debe ser una URL válida"),
  n8nWebhookSecret: z.string().optional().or(z.literal("")),
  logo: z.string().optional().or(z.literal("")),
  isActive: z.boolean().default(true)
});

type AssistantFormData = z.infer<typeof assistantFormSchema>;

export default function AssistantConfig() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const assistantId = params.id ? parseInt(params.id) : null;
  const isEditMode = !!assistantId;

  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [testMessage, setTestMessage] = useState("Hola, este es un mensaje de prueba desde ChatBridge");
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<number>(0);
  const [webhookTestResult, setWebhookTestResult] = useState<{
    success: boolean | null;
    response: string | null;
    error: string | null;
  }>({ success: null, response: null, error: null });

  const form = useForm<AssistantFormData>({
    resolver: zodResolver(assistantFormSchema),
    defaultValues: {
      name: "",
      n8nWebhookUrl: "",
      n8nWebhookSecret: "",
      logo: "",
      isActive: true
    }
  });

  // Fetch clients for selection
  const { data: clients = [] } = useQuery({
    queryKey: [`/api/agencies/${AGENCY_ID}/clients`],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients`);
      if (!response.ok) throw new Error('Error al cargar clientes');
      return response.json();
    }
  });

  // Fetch existing assistant data if editing
  const { data: existingAssistant, isLoading: loadingAssistant, refetch: refetchAssistant } = useQuery({
    queryKey: [`/api/assistants/${assistantId}`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}`);
      if (!response.ok) throw new Error('Error al cargar el asistente');
      const data = await response.json();

      console.log('Loading assistant data:', data);

      return data;
    },
    enabled: isEditMode,
    staleTime: 0, // Always refetch fresh data for assistant configuration
    refetchOnMount: true,
    refetchOnWindowFocus: true
  });

  // Update form when assistant data is loaded
  useEffect(() => {
    if (existingAssistant && isEditMode) {
      const formData = {
        clientId: existingAssistant.clientId || undefined,
        name: existingAssistant.name || '',
        n8nWebhookUrl: existingAssistant.n8nWebhookUrl || '',
        n8nWebhookSecret: existingAssistant.n8nWebhookSecret || '',
        logo: existingAssistant.logo || '',
        isActive: existingAssistant.isActive !== undefined ? existingAssistant.isActive : true
      };

      console.log('Form data to set:', formData);
      form.reset(formData);

      // Set logo preview if exists
      if (existingAssistant.logo) {
        setLogoPreview(existingAssistant.logo);
      }
    }
  }, [existingAssistant, isEditMode, form]);

  // Force refresh assistant data after successful save
  useEffect(() => {
    if (isEditMode && assistantId && lastSavedTimestamp > 0) {
      queryClient.refetchQueries({ queryKey: [`/api/assistants/${assistantId}`] });
    }
  }, [isEditMode, assistantId, lastSavedTimestamp, queryClient]);

  // Ensure fresh data on page load/refresh by refetching immediately
  useEffect(() => {
    if (isEditMode && assistantId) {
      // Small delay to ensure component is fully mounted
      const timeoutId = setTimeout(() => {
        refetchAssistant();
      }, 100);
      
      return () => clearTimeout(timeoutId);
    }
  }, [isEditMode, assistantId, refetchAssistant]);

  // Fetch existing widget for this assistant
  const { data: existingWidget } = useQuery({
    queryKey: [`/api/assistants/${assistantId}/widget`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}/widget`);
      if (!response.ok) {
        if (response.status === 404) return null; // No widget exists yet
        throw new Error('Error al cargar el widget');
      }
      return response.json();
    },
    enabled: !!assistantId && isEditMode
  });

  // Get client data for header display
  const selectedClientId = form.watch('clientId');
  const selectedClient = clients.find((c: any) => c.id === selectedClientId);

  // Save assistant mutation
  const saveAssistant = useMutation({
    mutationFn: async (data: AssistantFormData) => {
      const url = isEditMode ? `/api/assistants/${assistantId}` : '/api/assistants';
      const method = isEditMode ? 'PUT' : 'POST';

      console.log('Sending assistant data to URL:', url, 'with method:', method);
      console.log('Data being sent:', data);

      const response = await apiRequest(method, url, data);
      const result = await response.json();
      console.log('Response received:', result);
      return result;
    },
    onSuccess: (data) => {
      // Update the cache with the new data immediately
      queryClient.setQueryData([`/api/assistants/${assistantId}`], data);
      
      // Invalidate cache to refresh assistant list
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'assistants'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      
      // Force refresh to ensure UI updates with latest data
      if (isEditMode && assistantId) {
        refetchAssistant();
      }
      
      // Force a timestamp update to trigger form refresh
      setLastSavedTimestamp(Date.now());
      
      toast({
        title: isEditMode ? "Asistente actualizado" : "Asistente creado",
        description: isEditMode 
          ? "Los cambios han sido guardados correctamente." 
          : "El asistente ha sido creado exitosamente."
      });

      // Don't navigate away in edit mode, keep user on the same page
      if (!isEditMode) {
        setLocation('/assistants');
      }
    },
    onError: (error) => {
      console.error('Error saving assistant:', error);
      const errorMessage = error?.response?.data?.message || error?.message || 'Error desconocido';
      toast({
        title: "Error",
        description: `No se pudo ${isEditMode ? 'actualizar' : 'crear'} el asistente: ${errorMessage}`,
        variant: "destructive"
      });
    }
  });

  // Handle logo upload
  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) { // 5MB limit
      toast({
        title: "Error",
        description: "El archivo debe ser menor a 5MB.",
        variant: "destructive"
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setLogoPreview(result);
      form.setValue('logo', result);
    };

    reader.readAsDataURL(file);
  };

  // Test webhook connection
  const testWebhookConnection = async () => {
    const webhookUrl = form.getValues('n8nWebhookUrl');
    const webhookSecret = form.getValues('n8nWebhookSecret');

    if (!webhookUrl) {
      toast({
        title: "Error",
        description: "Debe ingresar la URL del webhook antes de probar.",
        variant: "destructive"
      });
      return;
    }

    if (!testMessage.trim()) {
      toast({
        title: "Error",
        description: "Debe ingresar un mensaje de prueba.",
        variant: "destructive"
      });
      return;
    }

    setTestingWebhook(true);
    setWebhookTestResult({ success: null, response: null, error: null });

    try {
      // Send test message to webhook
      const testPayload = {
        message: testMessage,
        sessionId: "test-session-" + Date.now(),
        timestamp: new Date().toISOString(),
        type: "test",
        sender: "user"
      };

      const headers: HeadersInit = {
        'Content-Type': 'application/json'
      };

      if (webhookSecret) {
        headers['Authorization'] = `Bearer ${webhookSecret}`;
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(testPayload)
      });

      if (response.ok) {
        // Try to parse the response
        const responseText = await response.text();
        let responseData;

        try {
          responseData = JSON.parse(responseText);
        } catch {
          responseData = responseText;
        }

        setWebhookTestResult({
          success: true,
          response: typeof responseData === 'string' ? responseData : JSON.stringify(responseData, null, 2),
          error: null
        });

        // Mark webhook as verified in the backend if we have an assistant ID
        if (assistantId) {
          try {
            const response = await fetch(`/api/assistants/${assistantId}/validate-webhook`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                testMessage,
                webhookUrl
              })
            });

            if (response.ok) {
              // Refresh assistant data to get updated verification status
              queryClient.invalidateQueries({ queryKey: [`/api/assistants/${assistantId}`] });
            }
          } catch (verifyError) {
            console.warn('Failed to mark webhook as verified:', verifyError);
          }
        }

        toast({
          title: "Webhook verificado",
          description: "El webhook respondió correctamente y ha sido marcado como verificado.",
        });
      } else {
        const errorText = await response.text();
        setWebhookTestResult({
          success: false,
          response: null,
          error: `Error ${response.status}: ${errorText || 'Sin respuesta'}`
        });

        toast({
          title: "Error en la prueba",
          description: `El webhook devolvió error ${response.status}`,
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error('Error testing webhook:', error);
      setWebhookTestResult({
        success: false,
        response: null,
        error: `Error de conexión: ${error.message}`
      });

      toast({
        title: "Error de conexión",
        description: "No se pudo conectar al webhook. Verifique la URL.",
        variant: "destructive"
      });
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleSubmit = (data: AssistantFormData) => {
    console.log('Sending assistant data:', data);

    // Process and clean data
    const processedData = {
      ...data,
      clientId: data.clientId ? Number(data.clientId) : undefined,
      n8nWebhookSecret: data.n8nWebhookSecret || undefined,
      logo: data.logo || undefined
    };

    console.log('Processed assistant data:', processedData);
    saveAssistant.mutate(processedData);
  };

  const pageTitle = isEditMode ? "Configurar Asistente IA" : "Crear Asistente IA";
  const pageDescription = isEditMode ? "Modifique la configuración del asistente" : "Configure un nuevo asistente de IA para su cliente";

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation('/assistants')}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Button>

              <div className="flex items-center space-x-2">
                <Bot className="h-5 w-5 text-blue-600" />
                <div>
                  <h1 className="text-lg font-semibold text-gray-900">{pageTitle}</h1>
                  <p className="text-sm text-gray-500">{pageDescription}</p>
                </div>
              </div>
            </div>

            {selectedClient && (
              <div className="flex items-center space-x-2">
                <Building2 className="h-4 w-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-700">{selectedClient.name}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Configuration Form */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bot className="h-5 w-5" />
                  Configuración del Asistente
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
                    {/* Client Information - Read Only */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-gray-600" />
                        <h3 className="text-sm font-medium text-gray-900">Cliente Asociado</h3>
                      </div>

                      {selectedClient ? (
                        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                          <div className="flex items-center gap-3">
                            {selectedClient.logo && (
                              <img 
                                src={selectedClient.logo} 
                                alt={selectedClient.name} 
                                className="w-10 h-10 rounded-lg object-cover"
                              />
                            )}
                            <div>
                              <p className="font-medium text-gray-900">{selectedClient.name}</p>
                              <p className="text-sm text-gray-600">{selectedClient.domain}</p>
                              <p className="text-xs text-blue-600 mt-1">
                                Este asistente está asociado a este cliente
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                          <div className="text-center text-gray-500">
                            <Building2 className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                            <p className="text-sm">Sin cliente asociado</p>
                            <p className="text-xs text-gray-400 mt-1">
                              La asociación se gestiona desde la configuración del cliente
                            </p>
                          </div>
                        </div>
                      )}

                      <Alert className="bg-amber-50 border-amber-200">
                        <Info className="h-4 w-4" />
                        <AlertDescription className="text-amber-800">
                          <strong>Nota:</strong> Para cambiar la asociación de este asistente a otro cliente, 
                          ve a la configuración del cliente correspondiente.
                        </AlertDescription>
                      </Alert>
                    </div>

                    <Separator />

                    {/* Basic Information */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <Info className="h-4 w-4 text-gray-600" />
                        <h3 className="text-sm font-medium text-gray-900">Información Básica</h3>
                      </div>

                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nombre del Asistente <span className="text-red-500">*</span></FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="Ej: Asistente de Soporte TechStart" 
                                {...field} 
                                className="focus:ring-blue-500 focus:border-blue-500"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Logo Upload */}
                      <div className="space-y-2">
                        <Label>Logo del Asistente</Label>
                        <div className="flex items-center gap-4">
                          <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden">
                            {logoPreview ? (
                              <img 
                                src={logoPreview} 
                                alt="Logo preview" 
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Bot className="h-8 w-8 text-gray-400" />
                            )}
                          </div>
                          <div className="flex-1">
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleLogoUpload}
                              className="hidden"
                              id="logo-upload"
                            />
                            <label htmlFor="logo-upload">
                              <Button
                                type="button"
                                variant="outline"
                                className="cursor-pointer"
                                asChild
                              >
                                <span className="flex items-center gap-2">
                                  <Upload className="h-4 w-4" />
                                  Subir Logo
                                </span>
                              </Button>
                            </label>
                            <p className="text-xs text-gray-500 mt-1">
                              Tamaño máximo: 5MB. Formatos: PNG, JPG, GIF
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Status Toggle */}
                      <FormField
                        control={form.control}
                        name="isActive"
                        render={({ field }) => (
                          <FormItem className="flex items-center justify-between">
                            <div className="space-y-0.5">
                              <FormLabel className="text-base">Estado del Asistente</FormLabel>
                              <p className="text-sm text-gray-500">
                                {field.value ? 'Activo - El asistente responderá a mensajes' : 'Inactivo - El asistente no responderá'}
                              </p>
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

                    <Separator />

                    {/* Webhook Configuration */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <Zap className="h-4 w-4 text-gray-600" />
                        <h3 className="text-sm font-medium text-gray-900">Configuración del Webhook N8N</h3>
                      </div>

                      <FormField
                        control={form.control}
                        name="n8nWebhookUrl"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>URL del Webhook <span className="text-red-500">*</span></FormLabel>
                            <FormControl>
                              <Input 
                                placeholder="https://your-n8n-instance.com/webhook/..." 
                                {...field} 
                                className="focus:ring-blue-500 focus:border-blue-500"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="n8nWebhookSecret"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Secreto del Webhook (Opcional)</FormLabel>
                            <FormControl>
                              <div className="flex items-center gap-2">
                                <Input 
                                  type={showSecret ? "text" : "password"}
                                  placeholder="clave-secreta-opcional"
                                  {...field}
                                  className="focus:ring-blue-500 focus:border-blue-500"
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setShowSecret(!showSecret)}
                                >
                                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </Button>
                              </div>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {/* Webhook Test */}
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="test-message">Mensaje de Prueba</Label>
                          <Input
                            id="test-message"
                            value={testMessage}
                            onChange={(e) => setTestMessage(e.target.value)}
                            placeholder="Escribe un mensaje para probar el webhook..."
                            className="focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={testWebhookConnection}
                            disabled={testingWebhook || !form.getValues('n8nWebhookUrl')}
                            className="flex items-center gap-2"
                          >
                            <TestTube className="h-4 w-4" />
                            {testingWebhook ? 'Enviando...' : 'Enviar Mensaje de Prueba'}
                          </Button>
                        </div>

                        {/* Test Results */}
                        {webhookTestResult.success !== null && (
                          <div className="space-y-3">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium">Estado de la Prueba:</span>
                              {webhookTestResult.success === true && (
                                <div className="flex items-center gap-2">
                                  <CheckCircle className="h-4 w-4 text-green-500" />
                                  <span className="text-sm text-green-700">Exitoso</span>
                                </div>
                              )}
                              {webhookTestResult.success === false && (
                                <div className="flex items-center gap-2">
                                  <XCircle className="h-4 w-4 text-red-500" />
                                  <span className="text-sm text-red-700">Error</span>
                                </div>
                              )}
                            </div>

                            {webhookTestResult.response && (
                              <div className="space-y-2">
                                <Label className="text-sm font-medium text-green-700">Respuesta Recibida:</Label>
                                <div className="p-3 bg-green-50 border border-green-200 rounded-md">
                                  <pre className="text-sm text-green-800 whitespace-pre-wrap break-words">
                                    {webhookTestResult.response}
                                  </pre>
                                </div>
                              </div>
                            )}

                            {webhookTestResult.error && (
                              <div className="space-y-2">
                                <Label className="text-sm font-medium text-red-700">Error:</Label>
                                <div className="p-3 bg-red-50 border border-red-200 rounded-md">
                                  <pre className="text-sm text-red-800 whitespace-pre-wrap break-words">
                                    {webhookTestResult.error}
                                  </pre>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Submit Button */}
                    <div className="flex justify-end space-x-2 pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setLocation('/')}
                      >
                        Cancelar
                      </Button>
                      <Button 
                        type="submit" 
                        disabled={saveAssistant.isPending}
                        className="flex items-center gap-2"
                      >
                        <Save className="h-4 w-4" />
                        {saveAssistant.isPending 
                          ? (isEditMode ? 'Actualizando...' : 'Creando...')
                          : (isEditMode ? 'Actualizar Asistente' : 'Crear Asistente')
                        }
                      </Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar with Information */}
          <div className="space-y-6">
            {/* Status Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Estado Actual</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Estado:</span>
                    <Badge variant={form.watch('isActive') ? 'default' : 'secondary'}>
                      {form.watch('isActive') ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </div>
                  {selectedClient && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Cliente:</span>
                      <span className="text-sm font-medium">{selectedClient.name}</span>
                    </div>
                  )}
                  {existingAssistant && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Webhook:</span>
                      {existingAssistant.webhookVerified && 
                       existingAssistant.lastVerifiedWebhookUrl === form.watch('n8nWebhookUrl') ? (
                        <Badge variant="default" className="bg-green-600">
                          Verificado
                        </Badge>
                      ) : existingAssistant.webhookVerified && 
                              existingAssistant.lastVerifiedWebhookUrl !== form.watch('n8nWebhookUrl') ? (
                        <Badge variant="secondary" className="bg-yellow-600 text-white">
                          Requiere verificación
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          No verificado
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Widget Configuration Card - Show if webhook is verified, test was successful, or URL has been tested before */}
            {existingAssistant && (
              existingAssistant.webhookVerified || 
              webhookTestResult?.success || 
              (existingAssistant.lastVerifiedWebhookUrl && existingAssistant.lastVerifiedWebhookUrl === form.watch('n8nWebhookUrl'))
            ) && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Monitor className="h-4 w-4" />
                    Widget de Chat
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                      <CheckCircle className="h-4 w-4 text-green-600" />
                      <div className="flex-1">
                        <p className="text-sm text-green-800 font-medium">
                          ✓ {existingAssistant.webhookVerified ? 'Webhook verificado' : 'Webhook probado'}
                        </p>
                        {existingAssistant.webhookVerified && existingAssistant.webhookVerifiedAt && (
                          <p className="text-xs text-green-600 mt-1">
                            Verificado el {new Date(existingAssistant.webhookVerifiedAt).toLocaleDateString('es-ES', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </p>
                        )}
                        {!existingAssistant.webhookVerified && webhookTestResult?.success && (
                          <p className="text-xs text-green-600 mt-1">
                            Prueba exitosa - Configure el widget ahora
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-gray-600">
                      Configure el widget de chat que se integrará en el sitio web del cliente.
                    </p>

                    <div className="flex gap-3">
                      <Button
                        type="button"
                        variant="default"
                        onClick={() => {
                          // Navigate to client widget configuration with proper routes
                          if (existingWidget) {
                            setLocation(`/client/${selectedClient?.id}/widget/${existingWidget.id}/configure`);
                          } else {
                            setLocation(`/client/${selectedClient?.id}/widget/${existingAssistant.id}`);
                          }
                        }}
                        className="flex items-center gap-2"
                      >
                        <Settings className="h-4 w-4" />
                        {existingWidget ? 'Configurar Widget' : 'Crear Widget'}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Help Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Ayuda</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-sm text-gray-600">
                  <p>
                    <strong>Webhook URL:</strong> Esta es la URL que N8N utilizará para recibir mensajes de los usuarios.
                  </p>
                  <p>
                    <strong>Secreto:</strong> Token opcional para autenticar las peticiones al webhook.
                  </p>
                  <p>
                    <strong>Prueba de Conexión:</strong> Envía un mensaje real al webhook y muestra la respuesta recibida. Edita el mensaje de prueba para probar diferentes escenarios.
                  </p>
                  <p>
                    <strong>Respuesta:</strong> La respuesta del webhook se mostrará tal como la devuelva N8N, incluyendo texto o JSON.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Instructions */}
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                Asegúrese de que su workflow de N8N esté configurado para recibir peticiones HTTP POST en la URL del webhook especificada.
              </AlertDescription>
            </Alert>
          </div>
        </div>
      </div>
    </div>
  );
}