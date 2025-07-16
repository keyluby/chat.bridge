import { useQuery } from "@tanstack/react-query";
import { Plus, Grid3X3, Users, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import Sidebar from "@/components/layout/sidebar";

const AGENCY_ID = 1; // Mock agency ID

export default function WidgetsPage() {
  // Fetch clients with assistants to build widget data
  const { data: clients = [], isLoading } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'clients'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients`);
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    }
  });

  // Create mock widgets from assistants (in real app would fetch from widgets table)
  const widgets = clients.flatMap(client => 
    client.assistants.map(assistant => ({
      id: `widget_${assistant.id}`,
      assistantId: assistant.id,
      assistantName: assistant.name,
      clientName: client.name,
      clientId: client.id,
      theme: 'blue',
      position: 'bottom-right',
      size: 'medium',
      isActive: assistant.isActive,
      embedCode: `<script src="https://chatbridge.app/widget/${assistant.id}"></script>`
    }))
  );

  if (isLoading) {
    return (
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Cargando widgets...</p>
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
              <h1 className="text-3xl font-bold text-gray-900">Widgets</h1>
              <p className="mt-2 text-gray-600">
                Gestiona los widgets de chat para los sitios web de tus clientes
              </p>
            </div>
            <Link href="/widget-builder">
              <Button className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Crear Widget
              </Button>
            </Link>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-purple-100 rounded-lg">
                    <Grid3X3 className="h-6 w-6 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Total Widgets</p>
                    <p className="text-2xl font-bold text-gray-900">{widgets.length}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <Eye className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Widgets Activos</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {widgets.filter(w => w.isActive).length}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Users className="h-6 w-6 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Sitios Conectados</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {new Set(widgets.map(w => w.clientId)).size}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Widgets Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {widgets.map((widget) => (
              <Link key={widget.id} href={`/widget-builder/${widget.assistantId}`}>
                <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                        <Grid3X3 className="h-6 w-6 text-purple-600" />
                      </div>
                      <Badge variant={widget.isActive ? 'default' : 'secondary'}>
                        {widget.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div>
                        <h3 className="font-semibold text-gray-900">{widget.assistantName}</h3>
                        <p className="text-sm text-gray-600">Cliente: {widget.clientName}</p>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-gray-600">Tema:</span>
                          <span className="ml-1 font-medium capitalize">{widget.theme}</span>
                        </div>
                        <div>
                          <span className="text-gray-600">Tamaño:</span>
                          <span className="ml-1 font-medium capitalize">{widget.size}</span>
                        </div>
                      </div>
                      
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600">Posición:</span>
                        <Badge variant="outline">
                          {widget.position.replace('-', ' ')}
                        </Badge>
                      </div>

                      <div className="pt-3 border-t border-gray-100">
                        <p className="text-xs text-gray-500">
                          Widget ID: {widget.id}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}

            {/* Add Widget Card */}
            <Link href="/widget-builder">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200 border-dashed border-2 border-gray-300 hover:border-purple-400">
                <CardContent className="flex flex-col items-center justify-center h-full py-12">
                  <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center mb-4">
                    <Plus className="h-6 w-6 text-gray-400" />
                  </div>
                  <h3 className="font-medium text-gray-700 mb-2">Crear Widget</h3>
                  <p className="text-sm text-gray-500 text-center">
                    Diseña un nuevo widget de chat
                  </p>
                </CardContent>
              </Card>
            </Link>
          </div>

          {/* Empty State */}
          {widgets.length === 0 && (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <Grid3X3 className="h-8 w-8 text-gray-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">No hay widgets creados</h3>
              <p className="text-gray-600 mb-6">Crea tu primer widget para conectar con sitios web</p>
              <Link href="/widget-builder">
                <Button className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Crear Primer Widget
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}