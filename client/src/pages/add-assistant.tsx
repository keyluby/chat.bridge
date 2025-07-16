import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Send, CheckCircle, XCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link, useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertAssistantSchema } from "@shared/schema";

const AGENCY_ID = 1; // Mock agency ID

export default function AddAssistant() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [testMessage, setTestMessage] = useState("Hola, este es un mensaje de prueba");
  const [testResponse, setTestResponse] = useState<any>(null);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  // Fetch clients for selection
  const { data: clients = [] } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'clients'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients`);
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    }
  });

  const form = useForm({
    resolver: zodResolver(insertAssistantSchema),
    defaultValues: {
      clientId: 0,
      name: "",
      n8nWebhookUrl: "",
      n8nWebhookSecret: "",
      isActive: true
    }
  });

  const createAssistantMutation = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest("POST", "/api/assistants", data);
    },
    onSuccess: () => {
      toast({ 
        title: "Asistente conectado exitosamente",
        description: "El asistente N8N ha sido configurado correctamente"
      });
      setLocation("/");
    },
    onError: (error) => {
      console.error("Error creating assistant:", error);
      toast({ 
        title: "Error al conectar asistente", 
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive" 
      });
    }
  });

  const testWebhook = async () => {
    const webhookUrl = form.getValues("n8nWebhookUrl");
    const webhookSecret = form.getValues("n8nWebhookSecret");
    
    if (!webhookUrl) {
      toast({
        title: "URL de webhook requerida",
        description: "Por favor ingrese la URL del webhook antes de probar",
        variant: "destructive"
      });
      return;
    }

    setTestStatus('testing');
    setTestResponse(null);

    try {
      // Create a test payload
      const testPayload = {
        sessionId: `test_${Date.now()}`,
        content: testMessage,
        sender: "user",
        messageType: "text",
        timestamp: new Date().toISOString()
      };

      // Add secret header if provided
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      
      if (webhookSecret) {
        headers['X-Webhook-Secret'] = webhookSecret;
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(testPayload)
      });

      const responseData = await response.text();
      let parsedResponse;
      
      try {
        parsedResponse = JSON.parse(responseData);
      } catch {
        parsedResponse = responseData;
      }

      if (response.ok) {
        setTestStatus('success');
        setTestResponse({
          status: response.status,
          statusText: response.statusText,
          data: parsedResponse,
          headers: Object.fromEntries(response.headers.entries())
        });
        toast({
          title: "Prueba exitosa",
          description: "El webhook respondió correctamente"
        });
      } else {
        setTestStatus('error');
        setTestResponse({
          status: response.status,
          statusText: response.statusText,
          error: parsedResponse
        });
        toast({
          title: "Error en la prueba",
          description: `El webhook respondió con error ${response.status}`,
          variant: "destructive"
        });
      }
    } catch (error) {
      setTestStatus('error');
      setTestResponse({
        error: error instanceof Error ? error.message : "Error de conexión",
        details: "No se pudo conectar con el webhook"
      });
      toast({
        title: "Error de conexión",
        description: "No se pudo conectar con el webhook",
        variant: "destructive"
      });
    }
  };

  const handleSubmit = async (data: any) => {
    createAssistantMutation.mutate(data);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-16">
            <Link href="/">
              <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-600 mr-4">
                <ArrowLeft className="h-4 w-4" />
                Volver al Dashboard
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Conectar Asistente N8N</h1>
              <p className="text-sm text-gray-500">Configure y pruebe la conexión con su asistente de N8N</p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Configuration Form */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                🤖 Configuración del Asistente
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cliente</FormLabel>
                        <Select onValueChange={(value) => field.onChange(parseInt(value))}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Seleccione un cliente" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {clients.map((client: any) => (
                              <SelectItem key={client.id} value={client.id.toString()}>
                                {client.name}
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
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre del Asistente</FormLabel>
                        <FormControl>
                          <Input placeholder="Ej: Asistente de Soporte" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="n8nWebhookUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>URL del Webhook N8N</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="https://your-n8n-instance.com/webhook/..." 
                            {...field} 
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
                          <Input 
                            type="password" 
                            placeholder="clave-secreta"
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <div className="flex justify-end space-x-2">
                    <Link href="/">
                      <Button type="button" variant="outline">
                        Cancelar
                      </Button>
                    </Link>
                    <Button 
                      type="submit" 
                      disabled={createAssistantMutation.isPending}
                    >
                      {createAssistantMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Conectando...
                        </>
                      ) : (
                        "Conectar Asistente"
                      )}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Webhook Testing */}
          <Card>
            <CardHeader>
              <CardTitle>Prueba de Conexión</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700">Mensaje de Prueba</label>
                <Textarea
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  placeholder="Mensaje que se enviará al webhook..."
                  className="mt-1"
                />
              </div>

              <Button 
                onClick={testWebhook}
                disabled={testStatus === 'testing'}
                className="w-full"
                variant="outline"
              >
                {testStatus === 'testing' ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Probando Conexión...
                  </>
                ) : (
                  <>
                    <Send className="mr-2 h-4 w-4" />
                    Probar Webhook
                  </>
                )}
              </Button>

              {/* Test Results */}
              {testResponse && (
                <div className="space-y-3">
                  <Alert className={testStatus === 'success' ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}>
                    <div className="flex items-center">
                      {testStatus === 'success' ? (
                        <CheckCircle className="h-4 w-4 text-green-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                      <AlertDescription className="ml-2">
                        {testStatus === 'success' ? 'Conexión exitosa' : 'Error en la conexión'}
                      </AlertDescription>
                    </div>
                  </Alert>

                  <div className="bg-gray-100 p-3 rounded-lg">
                    <h4 className="text-sm font-medium text-gray-700 mb-2">Respuesta del Webhook:</h4>
                    <pre className="text-xs bg-white p-2 rounded border overflow-auto max-h-40">
                      {JSON.stringify(testResponse, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              <div className="bg-blue-50 p-4 rounded-lg">
                <h4 className="text-sm font-medium text-blue-900 mb-2">Instrucciones de Configuración</h4>
                <ul className="text-xs text-blue-800 space-y-1">
                  <li>• Configure su workflow de N8N para recibir webhooks</li>
                  <li>• Asegúrese de que el endpoint responda con formato JSON</li>
                  <li>• Para respuestas, use el endpoint: <code>/api/webhook/[assistantId]</code></li>
                  <li>• Pruebe ambas direcciones antes de guardar la configuración</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}