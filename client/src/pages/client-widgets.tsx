import { useState, useEffect } from "react";
import { useParams, useLocation, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Settings, Eye, Code, LogOut, Plus, Edit } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Client, Assistant, Widget } from "@shared/schema";

export default function ClientWidgets() {
  const params = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [clientAuth, setClientAuth] = useState<any>(null);
  
  const clientId = params.id ? parseInt(params.id as string) : null;

  // Check authentication on component mount
  useEffect(() => {
    const authData = sessionStorage.getItem('clientAuth');
    if (!authData || !clientId) {
      setLocation('/client-login');
      return;
    }
    
    const parsedAuth = JSON.parse(authData);
    if (parsedAuth.clientId !== clientId) {
      setLocation('/client-login');
      return;
    }
    
    setClientAuth(parsedAuth);
  }, [clientId, setLocation]);

  // Fetch client data
  const { data: client } = useQuery({
    queryKey: ['/api/clients', clientId],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}`);
      if (!response.ok) throw new Error('Failed to fetch client');
      return response.json();
    },
    enabled: !!clientId && !!clientAuth
  });

  // Fetch client assistants with their widgets
  const { data: assistants = [] } = useQuery({
    queryKey: ['/api/clients', clientId, 'assistants'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/assistants`);
      if (!response.ok) throw new Error('Failed to fetch assistants');
      return response.json();
    },
    enabled: !!clientId && !!clientAuth
  });

  // Fetch widgets for each assistant
  const { data: widgets = [] } = useQuery({
    queryKey: ['/api/clients', clientId, 'widgets'],
    queryFn: async () => {
      const allWidgets = [];
      for (const assistant of assistants) {
        try {
          const response = await fetch(`/api/assistants/${assistant.id}/widget`);
          if (response.ok) {
            const widget = await response.json();
            allWidgets.push({ ...widget, assistantName: assistant.name, assistantId: assistant.id });
          }
        } catch (error) {
          console.warn(`No widget found for assistant ${assistant.id}`);
        }
      }
      return allWidgets;
    },
    enabled: !!clientId && !!clientAuth && assistants.length > 0
  });

  const handleLogout = () => {
    sessionStorage.removeItem('clientAuth');
    setLocation('/client-login');
    toast({
      title: "Sesión cerrada",
      description: "Has cerrado sesión exitosamente"
    });
  };

  const handleConfigureWidget = (assistantId: number, widgetId?: number) => {
    if (widgetId) {
      setLocation(`/widget/${widgetId}/configure`);
    } else {
      setLocation(`/widget/${assistantId}`);
    }
  };

  // Show loading or redirect if not authenticated
  if (!clientAuth) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Verificando autenticación...</p>
        </div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando información...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Link href={`/client/${clientId}/dashboard`}>
                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-600 mr-4">
                  <ArrowLeft className="h-4 w-4" />
                  Volver al Dashboard
                </Button>
              </Link>
              <div className="flex items-center">
                {client.logo ? (
                  <img 
                    src={client.logo} 
                    alt={client.name}
                    className="h-8 w-8 rounded-full object-cover mr-3"
                  />
                ) : (
                  <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center mr-3">
                    <span className="text-sm font-medium text-blue-600">
                      {client.name.split(' ').map((word: string) => word[0]).join('').toUpperCase().slice(0, 2)}
                    </span>
                  </div>
                )}
                <div>
                  <h1 className="text-lg font-semibold text-gray-900">Gestión de Widgets</h1>
                  <p className="text-sm text-gray-500">{client.name}</p>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <Button 
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="text-gray-500 hover:text-gray-700"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Cerrar Sesión
              </Button>
            </div>
          </div>
        </div>
      </div>
      
      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Widgets de Chat</h2>
          <p className="text-gray-600">
            Gestiona los widgets de chat para cada uno de tus asistentes. Cada asistente puede tener su propio widget personalizado.
          </p>
        </div>

        {assistants.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {assistants.map((assistant: any) => {
              const assistantWidget = widgets.find((w: any) => w.assistantId === assistant.id);
              
              return (
                <Card key={assistant.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center">
                        {assistant.logo ? (
                          <img 
                            src={assistant.logo} 
                            alt={assistant.name}
                            className="w-10 h-10 rounded-full object-cover mr-3"
                          />
                        ) : (
                          <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center mr-3">
                            <span className="text-sm font-medium text-blue-600">
                              {assistant.name.split(' ').map((word: string) => word[0]).join('').toUpperCase().slice(0, 2)}
                            </span>
                          </div>
                        )}
                        <div>
                          <CardTitle className="text-lg">{assistant.name}</CardTitle>
                          <p className="text-sm text-gray-500">
                            {assistantWidget ? 'Widget configurado' : 'Sin widget'}
                          </p>
                        </div>
                      </div>
                      <Badge className={assistant.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                        {assistant.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </div>
                  </CardHeader>
                  
                  <CardContent>
                    <div className="space-y-4">
                      {assistantWidget ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">Tema:</span>
                            <span className="font-medium capitalize">{assistantWidget.theme}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">Posición:</span>
                            <span className="font-medium">{assistantWidget.position}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">Tamaño:</span>
                            <span className="font-medium capitalize">{assistantWidget.size}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">Estado:</span>
                            <Badge className={assistantWidget.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}>
                              {assistantWidget.isActive ? 'Activo' : 'Inactivo'}
                            </Badge>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-4">
                          <div className="text-gray-400 mb-2">
                            <Settings className="h-8 w-8 mx-auto" />
                          </div>
                          <p className="text-sm text-gray-500">No hay widget configurado para este asistente</p>
                        </div>
                      )}
                      
                      <div className="flex gap-2 pt-4">
                        {assistantWidget ? (
                          <>
                            <Button 
                              size="sm" 
                              className="flex-1"
                              onClick={() => handleConfigureWidget(assistant.id, assistantWidget.id)}
                            >
                              <Edit className="mr-2 h-4 w-4" />
                              Configurar
                            </Button>
                            <Button 
                              size="sm" 
                              variant="outline"
                              onClick={() => {
                                // TODO: Implement preview functionality
                                toast({
                                  title: "Función no disponible",
                                  description: "La vista previa estará disponible próximamente"
                                });
                              }}
                            >
                              <Eye className="mr-2 h-4 w-4" />
                              Vista Previa
                            </Button>
                          </>
                        ) : (
                          <Button 
                            size="sm" 
                            className="w-full"
                            onClick={() => handleConfigureWidget(assistant.id)}
                            disabled={!assistant.isActive}
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            Crear Widget
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="text-center py-12">
              <div className="text-gray-400 mb-4">
                <Settings className="h-16 w-16 mx-auto" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">No hay asistentes disponibles</h3>
              <p className="text-gray-500 mb-4">
                Necesitas tener al menos un asistente configurado para crear widgets.
              </p>
              <Button onClick={() => setLocation(`/client/${clientId}/dashboard`)}>
                Volver al Dashboard
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}