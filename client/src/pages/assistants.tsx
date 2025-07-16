import { useQuery } from "@tanstack/react-query";
import { Plus, Bot, Users, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import Sidebar from "@/components/layout/sidebar";

const AGENCY_ID = 1; // Mock agency ID

export default function AssistantsPage() {
  // Fetch clients with assistants
  const { data: clients = [], isLoading } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'clients'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients`);
      if (!response.ok) throw new Error('Failed to fetch clients');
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

  if (isLoading) {
    return (
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Cargando asistentes...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />
      
      <div className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto px-6 py-8">
          {/* Page Header */}
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Asistentes IA</h1>
              <p className="mt-2 text-gray-600">
                Gestiona los asistentes de N8N conectados a tus clientes
              </p>
            </div>
            <Link href="/add-assistant">
              <Button className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Conectar Asistente
              </Button>
            </Link>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <Bot className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Total Asistentes</p>
                    <p className="text-2xl font-bold text-gray-900">{assistants.length}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Zap className="h-6 w-6 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Asistentes Activos</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {assistants.filter(a => a.isActive).length}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-purple-100 rounded-lg">
                    <Users className="h-6 w-6 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Clientes Conectados</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {clients.filter(c => c.assistants.length > 0).length}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Assistants Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {assistants.map((assistant) => (
              <Link key={assistant.id} href={`/assistant/${assistant.id}`}>
                <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                        <Bot className="h-6 w-6 text-green-600" />
                      </div>
                      <Badge variant={assistant.isActive ? 'default' : 'secondary'}>
                        {assistant.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div>
                        <h3 className="font-semibold text-gray-900">{assistant.name}</h3>
                        <p className="text-sm text-gray-600">Cliente: {assistant.clientName}</p>
                      </div>
                      
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Estado Webhook:</span>
                        <Badge variant={assistant.n8nWebhookUrl ? 'default' : 'secondary'}>
                          {assistant.n8nWebhookUrl ? 'Conectado' : 'Pendiente'}
                        </Badge>
                      </div>
                      
                      {assistant.n8nWebhookUrl && (
                        <div className="pt-3 border-t border-gray-100">
                          <p className="text-xs text-gray-500 truncate">
                            {assistant.n8nWebhookUrl}
                          </p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}

            {/* Add Assistant Card */}
            <Link href="/add-assistant">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200 border-dashed border-2 border-gray-300 hover:border-green-400">
                <CardContent className="flex flex-col items-center justify-center h-full py-12">
                  <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center mb-4">
                    <Plus className="h-6 w-6 text-gray-400" />
                  </div>
                  <h3 className="font-medium text-gray-700 mb-2">Conectar Asistente</h3>
                  <p className="text-sm text-gray-500 text-center">
                    Conecta un nuevo asistente de N8N
                  </p>
                </CardContent>
              </Card>
            </Link>
          </div>

          {/* Empty State */}
          {assistants.length === 0 && (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <Bot className="h-8 w-8 text-gray-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">No hay asistentes conectados</h3>
              <p className="text-gray-600 mb-6">Conecta tu primer asistente de N8N para comenzar</p>
              <Link href="/add-assistant">
                <Button className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Conectar Primer Asistente
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}