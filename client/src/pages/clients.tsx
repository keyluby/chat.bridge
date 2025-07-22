import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Users, Mail, Globe, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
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
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";

const AGENCY_ID = 1; // Mock agency ID

export default function ClientsPage() {
  const { toast } = useToast();
  // Fetch clients
  const { data: clients = [], isLoading } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'clients'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients?t=${Date.now()}`);
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    },
    staleTime: 0,
    cacheTime: 0
  });

  // Delete client mutation
  const deleteClientMutation = useMutation({
    mutationFn: async (clientId: number) => {
      const response = await apiRequest('DELETE', `/api/clients/${clientId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      toast({
        title: "Cliente eliminado",
        description: "El cliente y todos sus datos han sido eliminados correctamente."
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudo eliminar el cliente.",
        variant: "destructive"
      });
    }
  });

  if (isLoading) {
    return (
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Cargando clientes...</p>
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
              <h1 className="text-3xl font-bold text-gray-900">Clientes</h1>
              <p className="mt-2 text-gray-600">
                Gestiona los clientes de tu agencia y sus configuraciones
              </p>
            </div>
            <Link href="/add-client">
              <Button className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Agregar Cliente
              </Button>
            </Link>
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Users className="h-6 w-6 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Total Clientes</p>
                    <p className="text-2xl font-bold text-gray-900">{clients.length}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-green-100 rounded-lg">
                    <Users className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Clientes Activos</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {clients.filter(c => c.status === 'active').length}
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
                    <p className="text-sm text-gray-600">Asistentes Totales</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {clients.reduce((acc, c) => acc + c.assistants.length, 0)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Clients Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {clients.map((client) => (
              <Card key={client.id} className="hover:shadow-lg transition-shadow duration-200 bg-gradient-to-br from-blue-50 to-purple-50 border border-gray-200 rounded-2xl">
                <CardContent className="p-6">
                  <div className="space-y-4">
                    {/* Header with logo and status */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg overflow-hidden">
                          {(client as any).logo ? (
                            <img 
                              src={(client as any).logo} 
                              alt={client.name} 
                              className="w-full h-full object-cover rounded-2xl"
                            />
                          ) : (
                            <span className="text-xl font-bold text-white">
                              {client.name.charAt(0)}
                            </span>
                          )}
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900 text-lg">{client.name}</h3>
                          <div className="flex items-center gap-1 text-sm text-gray-600">
                            <Globe className="h-3 w-3" />
                            <span>{client.domain}</span>
                          </div>
                        </div>
                      </div>
                      <Badge 
                        variant={client.status === 'active' ? 'default' : 'secondary'}
                        className={client.status === 'active' 
                          ? 'bg-green-500 hover:bg-green-600 text-white' 
                          : 'bg-gray-400 text-white'
                        }
                      >
                        {client.status === 'active' ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-white bg-opacity-60 rounded-xl p-4 text-center">
                        <div className="text-2xl font-bold text-blue-600">{client.assistants.length}</div>
                        <div className="text-sm text-gray-600">Asistentes</div>
                      </div>
                      <div className="bg-white bg-opacity-60 rounded-xl p-4 text-center">
                        <div className="text-2xl font-bold text-purple-600">{client.conversationCount || 0}</div>
                        <div className="text-sm text-gray-600">Conversaciones</div>
                      </div>
                    </div>

                    {/* Contact */}
                    <div className="flex items-center gap-2 text-sm text-gray-600 bg-white bg-opacity-60 rounded-lg px-3 py-2">
                      <Mail className="h-4 w-4" />
                      <span className="truncate">{client.email}</span>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2 pt-2">
                      <Link href={`/client/${client.id}/dashboard`} className="flex-1">
                        <Button variant="outline" className="w-full bg-white bg-opacity-80 hover:bg-opacity-100">
                          Ver Dashboard
                        </Button>
                      </Link>
                      <Link href={`/client/${client.id}/settings`} className="flex-1">
                        <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                          Configurar
                        </Button>
                      </Link>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon"
                            className="bg-white bg-opacity-80 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                            disabled={deleteClientMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>¿Eliminar cliente?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta acción eliminará permanentemente el cliente "{client.name}" y todos sus asistentes, conversaciones y datos asociados. Esta acción no se puede deshacer.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteClientMutation.mutate(client.id)}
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

            {/* Add Client Card */}
            <Link href="/add-client">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200 border-dashed border-2 border-gray-300 hover:border-blue-400">
                <CardContent className="flex flex-col items-center justify-center h-full py-12">
                  <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center mb-4">
                    <Plus className="h-6 w-6 text-gray-400" />
                  </div>
                  <h3 className="font-medium text-gray-700 mb-2">Agregar Cliente</h3>
                  <p className="text-sm text-gray-500 text-center">
                    Crea un nuevo cliente para tu agencia
                  </p>
                </CardContent>
              </Card>
            </Link>
          </div>

          {/* Empty State */}
          {clients.length === 0 && (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <Users className="h-8 w-8 text-gray-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">No hay clientes aún</h3>
              <p className="text-gray-600 mb-6">Comienza agregando tu primer cliente</p>
              <Link href="/add-client">
                <Button className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Agregar Primer Cliente
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}