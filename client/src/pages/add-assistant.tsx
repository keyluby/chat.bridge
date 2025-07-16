
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Bot, Send, CheckCircle, XCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { insertAssistantSchema } from "@shared/schema";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import Navbar from "@/components/layout/navbar";

// Mock agency ID - in real app this would come from auth
const AGENCY_ID = 1;

interface TestResult {
  success: boolean;
  message: string;
  responseTime?: number;
}

export default function AddAssistant() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [testMessage, setTestMessage] = useState("Hola, este es un mensaje de prueba");
  const [sendTestResult, setSendTestResult] = useState<TestResult | null>(null);
  const [receiveTestResult, setReceiveTestResult] = useState<TestResult | null>(null);
  const [isTestingSend, setIsTestingSend] = useState(false);
  const [isTestingReceive, setIsTestingReceive] = useState(false);

  // Fetch clients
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

  const testSendMessage = async () => {
    const webhookUrl = form.getValues("n8nWebhookUrl");
    const webhookSecret = form.getValues("n8nWebhookSecret");
    
    if (!webhookUrl) {
      toast({ title: "Por favor ingrese la URL del webhook", variant: "destructive" });
      return;
    }

    setIsTestingSend(true);
    setSendTestResult(null);
    
    try {
      const startTime = Date.now();
      
      const payload = {
        sessionId: "test_session_" + Date.now(),
        content: testMessage,
        sender: "user",
        messageType: "text"
      };

      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };

      if (webhookSecret) {
        headers['Authorization'] = `Bearer ${webhookSecret}`;
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      const responseTime = Date.now() - startTime;

      if (response.ok) {
        setSendTestResult({
          success: true,
          message: "Mensaje enviado exitosamente al webhook de N8N",
          responseTime
        });
      } else {
        setSendTestResult({
          success: false,
          message: `Error HTTP ${response.status}: ${response.statusText}`
        });
      }
    } catch (error) {
      setSendTestResult({
        success: false,
        message: `Error de conexión: ${error instanceof Error ? error.message : 'Error desconocido'}`
      });
    } finally {
      setIsTestingSend(false);
    }
  };

  const testReceiveResponse = async () => {
    setIsTestingReceive(true);
    setReceiveTestResult(null);

    try {
      // Simulate testing the webhook endpoint that will receive responses
      const testPayload = {
        sessionId: "test_session_" + Date.now(),
        content: "Esta es una respuesta de prueba del asistente de N8N",
        sender: "ai",
        messageType: "text"
      };

      const response = await fetch('/api/webhook/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload)
      });

      if (response.ok) {
        setReceiveTestResult({
          success: true,
          message: "El endpoint de recepción está funcionando correctamente"
        });
      } else {
        setReceiveTestResult({
          success: false,
          message: "Error al probar el endpoint de recepción"
        });
      }
    } catch (error) {
      setReceiveTestResult({
        success: false,
        message: `Error al probar recepción: ${error instanceof Error ? error.message : 'Error desconocido'}`
      });
    } finally {
      setIsTestingReceive(false);
    }
  };

  const handleSubmit = async (data: any) => {
    try {
      const assistant = await apiRequest("POST", "/api/assistants", data);
      
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'stats'] });
      
      toast({ title: "Asistente conectado exitosamente" });
      setLocation("/");
    } catch (error) {
      toast({ 
        title: "Error al conectar asistente", 
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive" 
      });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center">
            <Link href="/">
              <Button variant="ghost" size="sm" className="mr-4">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Volver al Dashboard
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Conectar Asistente N8N</h1>
              <p className="mt-2 text-gray-600">Configure y pruebe la conexión con su asistente de N8N</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Assistant Configuration */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Bot className="h-5 w-5 mr-2" />
                Configuración del Asistente
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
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
                    <Button type="submit">
                      Conectar Asistente
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Testing Panel */}
          <Card>
            <CardHeader>
              <CardTitle>Pruebas de Conexión</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Send Message Test */}
              <div>
                <h4 className="font-medium mb-3">Prueba de Envío de Mensajes</h4>
                <div className="space-y-3">
                  <Textarea
                    value={testMessage}
                    onChange={(e) => setTestMessage(e.target.value)}
                    placeholder="Mensaje de prueba para enviar al webhook"
                    rows={3}
                  />
                  <Button 
                    onClick={testSendMessage}
                    disabled={isTestingSend || !form.getValues("n8nWebhookUrl")}
                    className="w-full"
                  >
                    {isTestingSend ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4 mr-2" />
                    )}
                    Probar Envío
                  </Button>
                  
                  {sendTestResult && (
                    <div className={`p-3 rounded-md flex items-start space-x-2 ${
                      sendTestResult.success 
                        ? 'bg-green-50 text-green-800' 
                        : 'bg-red-50 text-red-800'
                    }`}>
                      {sendTestResult.success ? (
                        <CheckCircle className="h-5 w-5 mt-0.5 text-green-600" />
                      ) : (
                        <XCircle className="h-5 w-5 mt-0.5 text-red-600" />
                      )}
                      <div>
                        <p className="font-medium">
                          {sendTestResult.success ? 'Prueba Exitosa' : 'Prueba Fallida'}
                        </p>
                        <p className="text-sm mt-1">{sendTestResult.message}</p>
                        {sendTestResult.responseTime && (
                          <p className="text-xs mt-1">
                            Tiempo de respuesta: {sendTestResult.responseTime}ms
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Receive Response Test */}
              <div>
                <h4 className="font-medium mb-3">Prueba de Recepción de Respuestas</h4>
                <Button 
                  onClick={testReceiveResponse}
                  disabled={isTestingReceive}
                  variant="outline"
                  className="w-full"
                >
                  {isTestingReceive ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Bot className="h-4 w-4 mr-2" />
                  )}
                  Probar Recepción
                </Button>
                
                {receiveTestResult && (
                  <div className={`p-3 rounded-md flex items-start space-x-2 mt-3 ${
                    receiveTestResult.success 
                      ? 'bg-green-50 text-green-800' 
                      : 'bg-red-50 text-red-800'
                  }`}>
                    {receiveTestResult.success ? (
                      <CheckCircle className="h-5 w-5 mt-0.5 text-green-600" />
                    ) : (
                      <XCircle className="h-5 w-5 mt-0.5 text-red-600" />
                    )}
                    <div>
                      <p className="font-medium">
                        {receiveTestResult.success ? 'Endpoint Funcional' : 'Error en Endpoint'}
                      </p>
                      <p className="text-sm mt-1">{receiveTestResult.message}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Instructions */}
              <div className="bg-blue-50 p-4 rounded-md">
                <h4 className="font-medium text-blue-900">Instrucciones de Configuración</h4>
                <ul className="mt-2 text-sm text-blue-700 space-y-1">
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
