import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import { 
  Bot, 
  Save, 
  ArrowLeft,
  Globe,
  Settings,
  Zap,
  LinkIcon,
  MessageCircle
} from "lucide-react";

export default function ConfigureAssistant() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const assistantId = parseInt(params.id as string);

  const [formData, setFormData] = useState({
    name: '',
    n8nWebhookUrl: '',
    systemPrompt: '',
    isActive: true
  });

  // Fetch assistant data
  const { data: assistant, isLoading } = useQuery({
    queryKey: ['/api/assistants', assistantId],
    queryFn: async () => {
      const response = await fetch(`/api/assistants/${assistantId}`);
      if (!response.ok) throw new Error('Failed to fetch assistant');
      const data = await response.json();
      setFormData({
        name: data.name || '',
        n8nWebhookUrl: data.n8nWebhookUrl || '',
        systemPrompt: data.systemPrompt || '',
        isActive: data.isActive
      });
      return data;
    }
  });

  // Update assistant mutation
  const updateAssistant = useMutation({
    mutationFn: async (updates: any) => {
      return apiRequest(`/api/assistants/${assistantId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates)
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/assistants', assistantId] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies'] });
      toast({
        title: "Configuración guardada",
        description: "Los cambios del asistente han sido guardados correctamente."
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudieron guardar los cambios.",
        variant: "destructive"
      });
    }
  });

  const handleSave = () => {
    updateAssistant.mutate(formData);
  };

  const handleTestWebhook = async () => {
    if (!formData.n8nWebhookUrl) {
      toast({
        title: "Error",
        description: "Por favor ingresa una URL de webhook válida.",
        variant: "destructive"
      });
      return;
    }

    try {
      const response = await fetch(formData.n8nWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'test',
          message: 'Prueba de conexión desde ChatBridge',
          sessionId: 'test-session'
        })
      });

      if (response.ok) {
        toast({
          title: "Webhook conectado",
          description: "La conexión con N8N fue exitosa."
        });
      } else {
        throw new Error('Webhook test failed');
      }
    } catch (error) {
      toast({
        title: "Error de conexión",
        description: "No se pudo conectar con el webhook de N8N.",
        variant: "destructive"
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Cargando configuración...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />

      <div className="flex-1 overflow-auto">
        <div className="max-w-4xl mx-auto px-6 py-8">
          {/* Header */}
          <div className="flex items-center gap-4 mb-8">
            <Button 
              variant="outline" 
              onClick={() => setLocation('/assistants')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver
            </Button>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-gradient-to-br from-green-500 to-blue-600 rounded-xl flex items-center justify-center">
                <Bot className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">Configurar Asistente</h1>
                <p className="text-gray-600">{assistant?.name}</p>
              </div>
            </div>
            <div className="ml-auto">
              <Badge 
                variant={formData.isActive ? 'default' : 'secondary'}
                className={formData.isActive 
                  ? 'bg-green-500 text-white' 
                  : 'bg-gray-400 text-white'
                }
              >
                {formData.isActive ? 'Activo' : 'Inactivo'}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Configuration */}
            <div className="lg:col-span-2 space-y-6">
              {/* Basic Settings */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Settings className="h-5 w-5" />
                    Configuración Básica
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="assistant-name">Nombre del Asistente</Label>
                      <Input
                        id="assistant-name"
                        value={formData.name}
                        onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Ej: Asistente de Ventas"
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <Label htmlFor="assistant-active">Estado del Asistente</Label>
                      <Switch
                        id="assistant-active"
                        checked={formData.isActive}
                        onCheckedChange={(checked) => setFormData(prev => ({ ...prev, isActive: checked }))}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* N8N Integration */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="h-5 w-5" />
                    Integración N8N
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="webhook-url">URL del Webhook N8N</Label>
                    <div className="flex gap-2">
                      <Input
                        id="webhook-url"
                        value={formData.n8nWebhookUrl}
                        onChange={(e) => setFormData(prev => ({ ...prev, n8nWebhookUrl: e.target.value }))}
                        placeholder="https://tu-instancia.n8n.cloud/webhook/..."
                        className="flex-1"
                      />
                      <Button 
                        variant="outline" 
                        onClick={handleTestWebhook}
                        className="flex items-center gap-2"
                      >
                        <Zap className="h-4 w-4" />
                        Probar
                      </Button>
                    </div>
                    <p className="text-sm text-gray-600">
                      Esta URL será utilizada para enviar mensajes de los usuarios a tu flujo de N8N
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* System Prompt */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    Prompt del Sistema
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="system-prompt">Instrucciones para el Asistente</Label>
                    <Textarea
                      id="system-prompt"
                      value={formData.systemPrompt}
                      onChange={(e) => setFormData(prev => ({ ...prev, systemPrompt: e.target.value }))}
                      placeholder="Eres un asistente de atención al cliente especializado en..."
                      className="min-h-[120px]"
                    />
                    <p className="text-sm text-gray-600">
                      Define cómo debe comportarse tu asistente y qué información debe proporcionar
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Save Button */}
              <div className="flex justify-end">
                <Button 
                  onClick={handleSave} 
                  disabled={updateAssistant.isPending}
                  className="flex items-center gap-2"
                >
                  <Save className="h-4 w-4" />
                  {updateAssistant.isPending ? 'Guardando...' : 'Guardar Cambios'}
                </Button>
              </div>
            </div>

            {/* Sidebar Info */}
            <div className="space-y-6">
              {/* Status */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Estado del Asistente</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Estado:</span>
                    <Badge variant={formData.isActive ? 'default' : 'secondary'}>
                      {formData.isActive ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Webhook:</span>
                    <Badge variant={formData.n8nWebhookUrl ? 'default' : 'secondary'}>
                      {formData.n8nWebhookUrl ? 'Conectado' : 'Pendiente'}
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              {/* Quick Actions */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Acciones Rápidas</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Button 
                    variant="outline" 
                    className="w-full justify-start"
                    onClick={() => setLocation(`/widget-builder/${assistantId}`)}
                  >
                    <LinkIcon className="h-4 w-4 mr-2" />
                    Configurar Widget
                  </Button>
                  <Button 
                    variant="outline" 
                    className="w-full justify-start"
                    onClick={() => setLocation(`/assistant/${assistantId}/conversations`)}
                  >
                    <Bot className="h-4 w-4 mr-2" />
                    Ver Conversaciones
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => setLocation(`/assistant/${assistantId}/channels`)}
                  >
                    <MessageCircle className="h-4 w-4 mr-2" />
                    Canales
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}