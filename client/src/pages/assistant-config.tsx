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
  EyeOff
} from "lucide-react";

const AGENCY_ID = 1;

// Form validation schema
const assistantFormSchema = insertAssistantSchema.extend({
  clientId: z.number().min(1, "Debe seleccionar un cliente"),
  name: z.string().min(1, "El nombre es requerido"),
  n8nWebhookUrl: z.string().url("Debe ser una URL válida"),
  n8nWebhookSecret: z.string().optional(),
  logo: z.string().optional(),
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
  const [webhookTestResult, setWebhookTestResult] = useState<{
    incoming: boolean | null;
    outgoing: boolean | null;
  }>({ incoming: null, outgoing: null });

  const form = useForm<AssistantFormData>({
    resolver: zodResolver(assistantFormSchema),
    defaultValues: {
      clientId: 0,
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
  const { data: existingAssistant, isLoading: loadingAssistant } = useQuery({
    queryKey: [`/api/assistants/${assistantId}`],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}`);
      if (!response.ok) throw new Error('Error al cargar el asistente');
      const data = await response.json();
      
      // Update form with fetched data
      const formData = {
        clientId: data.clientId || 0,
        name: data.name || '',
        n8nWebhookUrl: data.n8nWebhookUrl || '',
        n8nWebhookSecret: data.n8nWebhookSecret || '',
        logo: data.logo || '',
        isActive: data.isActive !== undefined ? data.isActive : true
      };
      
      console.log('Loading assistant data:', data);
      console.log('Form data to set:', formData);
      
      form.reset(formData);
      
      // Set logo preview if exists
      if (data.logo) {
        setLogoPreview(data.logo);
      }
      
      return data;
    },
    enabled: isEditMode
  });

  // Get client data for header display
  const selectedClientId = form.watch('clientId');
  const selectedClient = clients.find((c: any) => c.id === selectedClientId);

  // Save assistant mutation
  const saveAssistant = useMutation({
    mutationFn: async (data: AssistantFormData) => {
      const url = isEditMode ? `/api/assistants/${assistantId}` : '/api/assistants';
      const method = isEditMode ? 'PATCH' : 'POST';
      
      console.log('Sending assistant data:', data);
      
      return apiRequest(url, {
        method,
        body: JSON.stringify(data)
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/agencies/${AGENCY_ID}/clients`] });
      queryClient.invalidateQueries({ queryKey: [`/api/assistants`] });
      
      toast({
        title: isEditMode ? "Asistente actualizado" : "Asistente creado",
        description: isEditMode 
          ? "Los cambios han sido guardados correctamente." 
          : "El asistente ha sido creado exitosamente."
      });
      
      // Navigate to client settings page
      if (data && data.clientId) {
        setLocation(`/client/${data.clientId}/settings`);
      } else {
        setLocation('/');
      }
    },
    onError: (error) => {
      console.error('Error saving assistant:', error);
      toast({
        title: "Error",
        description: `No se pudo ${isEditMode ? 'actualizar' : 'crear'} el asistente.`,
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

    setTestingWebhook(true);
    setWebhookTestResult({ incoming: null, outgoing: null });

    try {
      // Test incoming message (send test message to webhook)
      try {
        const testPayload = {
          message: "Test message from ChatBridge",
          sessionId: "test-session-" + Date.now(),
          timestamp: new Date().toISOString()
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

        setWebhookTestResult(prev => ({
          ...prev,
          incoming: response.ok
        }));
      } catch (error) {
        setWebhookTestResult(prev => ({
          ...prev,
          incoming: false
        }));
      }

      // Test outgoing message (simulate response from N8N)
      try {
        const testResponse = await fetch('/api/webhook/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            webhookUrl,
            webhookSecret
          })
        });

        setWebhookTestResult(prev => ({
          ...prev,
          outgoing: testResponse.ok
        }));
      } catch (error) {
        setWebhookTestResult(prev => ({
          ...prev,
          outgoing: false
        }));
      }

    } catch (error) {
      console.error('Error testing webhook:', error);
      toast({
        title: "Error",
        description: "No se pudo probar la conexión del webhook.",
        variant: "destructive"
      });
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleSubmit = (data: AssistantFormData) => {
    console.log('Sending assistant data:', data);
    saveAssistant.mutate(data);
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
                onClick={() => setLocation(selectedClientId ? `/client/${selectedClientId}/settings` : '/')}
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
                    {/* Client Selection */}
                    <div className="space-y-4">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-gray-600" />
                        <h3 className="text-sm font-medium text-gray-900">Asociación con Cliente</h3>
                      </div>
                      
                      <FormField
                        control={form.control}
                        name="clientId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Cliente</FormLabel>
                            <Select 
                              onValueChange={(value) => field.onChange(parseInt(value))}
                              value={field.value ? field.value.toString() : ''}
                            >
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Seleccione un cliente" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {clients.map((client: any) => (
                                  <SelectItem key={client.id} value={client.id.toString()}>
                                    <div className="flex items-center gap-2">
                                      {client.logo && (
                                        <img 
                                          src={client.logo} 
                                          alt={client.name} 
                                          className="w-4 h-4 rounded object-cover"
                                        />
                                      )}
                                      {client.name}
                                    </div>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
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
                            <FormLabel>Nombre del Asistente</FormLabel>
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
                            <FormLabel>URL del Webhook</FormLabel>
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
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={testWebhookConnection}
                            disabled={testingWebhook || !form.getValues('n8nWebhookUrl')}
                            className="flex items-center gap-2"
                          >
                            <TestTube className="h-4 w-4" />
                            {testingWebhook ? 'Probando...' : 'Probar Conexión'}
                          </Button>
                        </div>

                        {(webhookTestResult.incoming !== null || webhookTestResult.outgoing !== null) && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <MessageSquare className="h-4 w-4 text-gray-600" />
                              <span className="text-sm font-medium">Mensajes Entrantes:</span>
                              {webhookTestResult.incoming === true && <CheckCircle className="h-4 w-4 text-green-500" />}
                              {webhookTestResult.incoming === false && <XCircle className="h-4 w-4 text-red-500" />}
                              {webhookTestResult.incoming === null && <span className="text-gray-400">No probado</span>}
                            </div>
                            <div className="flex items-center gap-2">
                              <Send className="h-4 w-4 text-gray-600" />
                              <span className="text-sm font-medium">Mensajes Salientes:</span>
                              {webhookTestResult.outgoing === true && <CheckCircle className="h-4 w-4 text-green-500" />}
                              {webhookTestResult.outgoing === false && <XCircle className="h-4 w-4 text-red-500" />}
                              {webhookTestResult.outgoing === null && <span className="text-gray-400">No probado</span>}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Submit Button */}
                    <div className="flex justify-end space-x-2 pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setLocation(selectedClientId ? `/client/${selectedClientId}/settings` : '/')}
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
                </div>
              </CardContent>
            </Card>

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
                    <strong>Prueba de Conexión:</strong> Verifica que el webhook esté funcionando correctamente en ambas direcciones.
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