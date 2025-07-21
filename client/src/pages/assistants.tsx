import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Bot, Users, Zap, Globe, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const AGENCY_ID = 1; // Mock agency ID

export default function AssistantsPage() {
  const { toast } = useToast();

  // Fetch clients with assistants
  const { data: clients = [], isLoading, refetch } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'clients'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients?t=${Date.now()}`);
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    },
    staleTime: 0,
    cacheTime: 0
  });

  // Toggle assistant status mutation
  const toggleAssistantStatus = useMutation({
    mutationFn: async ({ assistantId, isActive }: { assistantId: number; isActive: boolean }) => {
      const response = await apiRequest('PATCH', `/api/assistants/${assistantId}`, { isActive });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      toast({
        title: "Estado actualizado",
        description: "El estado del asistente ha sido actualizado correctamente."
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudo actualizar el estado del asistente.",
        variant: "destructive"
      });
    }
  });

  // Delete assistant mutation
  const deleteAssistantMutation = useMutation({
    mutationFn: async (assistantId: number) => {
      const response = await apiRequest('DELETE', `/api/assistants/${assistantId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      toast({
        title: "Asistente eliminado",
        description: "El asistente y todos sus datos han sido eliminados correctamente."
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudo eliminar el asistente.",
        variant: "destructive"
      });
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
              <Card key={assistant.id} className="hover:shadow-lg transition-shadow duration-200 bg-gradient-to-br from-green-50 to-blue-50 border border-gray-200 rounded-2xl">
                <CardContent className="p-6">
                  <div className="space-y-4">
                    {/* Header with logo and status */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 bg-gradient-to-br from-green-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg overflow-hidden">
                          {assistant.logo ? (
                            <img 
                              src={assistant.logo} 
                              alt={assistant.name} 
                              className="w-full h-full object-cover rounded-2xl"
                            />
                          ) : (
                            <Bot className="h-8 w-8 text-white" />
                          )}
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900 text-lg">{assistant.name}</h3>
                          <div className="flex items-center gap-1 text-sm text-gray-600">
                            <Users className="h-3 w-3" />
                            <span>{assistant.clientName || 'Sin cliente asignado'}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <Badge 
                          variant={assistant.isActive ? 'default' : 'secondary'}
                          className={assistant.isActive 
                            ? 'bg-green-500 hover:bg-green-600 text-white' 
                            : 'bg-gray-400 text-white'
                          }
                        >
                          {assistant.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                        <Switch
                          checked={assistant.isActive}
                          onCheckedChange={(checked) => {
                            toggleAssistantStatus.mutate({
                              assistantId: assistant.id,
                              isActive: checked
                            });
                          }}
                          disabled={toggleAssistantStatus.isPending}
                        />
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-white bg-opacity-60 rounded-xl p-4 text-center">
                        <div className="text-2xl font-bold text-green-600">
                          {assistant.n8nWebhookUrl ? '1' : '0'}
                        </div>
                        <div className="text-sm text-gray-600">Webhook</div>
                      </div>
                      <div className="bg-white bg-opacity-60 rounded-xl p-4 text-center">
                        <div className="text-2xl font-bold text-blue-600">12</div>
                        <div className="text-sm text-gray-600">Conversaciones</div>
                      </div>
                    </div>

                    {/* Webhook Status */}
                    <div className="flex items-center gap-2 text-sm text-gray-600 bg-white bg-opacity-60 rounded-lg px-3 py-2">
                      <Globe className="h-4 w-4" />
                      <span className="truncate">
                        {assistant.n8nWebhookUrl ? 'N8N Conectado' : 'Webhook Pendiente'}
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2 pt-2">
                      <Link href={`/assistant/${assistant.id}`} className="flex-1">
                        <Button variant="outline" className="w-full bg-white bg-opacity-80 hover:bg-opacity-100">
                          Ver Dashboard
                        </Button>
                      </Link>
                      <Link href={`/assistant/${assistant.id}/configure`} className="flex-1">
                        <Button className="w-full bg-green-600 hover:bg-green-700 text-white">
                          Configurar
                        </Button>
                      </Link>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon"
                            className="bg-white bg-opacity-80 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                            disabled={deleteAssistantMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>¿Eliminar asistente?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta acción eliminará permanentemente el asistente "{assistant.name}" y todas sus conversaciones, widgets y datos asociados. Esta acción no se puede deshacer.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteAssistantMutation.mutate(assistant.id)}
                              className="bg-red-600 hover:bg-red-700"
                            >
                              Eliminar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                </CardContent>
              </Card>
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