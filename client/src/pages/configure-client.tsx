import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";
import { 
  Building2, 
  Save, 
  ArrowLeft,
  Globe,
  Mail,
  Phone,
  Settings,
  Users,
  Bot
} from "lucide-react";

export default function ConfigureClient() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();
  const clientId = parseInt(params.id as string);

  const [formData, setFormData] = useState({
    name: '',
    domain: '',
    email: '',
    phone: '',
    description: '',
    industry: '',
    contactPerson: '',
    status: 'active' as 'active' | 'inactive'
  });

  // Fetch client data
  const { data: client, isLoading } = useQuery({
    queryKey: ['/api/clients', clientId],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}`);
      if (!response.ok) throw new Error('Failed to fetch client');
      const data = await response.json();
      setFormData({
        name: data.name || '',
        domain: data.domain || '',
        email: data.email || '',
        phone: data.phone || '',
        description: data.description || '',
        industry: data.industry || '',
        contactPerson: data.contactPerson || '',
        status: data.status || 'active'
      });
      return data;
    }
  });

  // Fetch client assistants
  const { data: assistants = [] } = useQuery({
    queryKey: ['/api/clients', clientId, 'assistants'],
    queryFn: async () => {
      const response = await fetch(`/api/clients/${clientId}/assistants`);
      if (!response.ok) throw new Error('Failed to fetch assistants');
      return response.json();
    }
  });

  // Update client mutation
  const updateClient = useMutation({
    mutationFn: async (updates: any) => {
      return apiRequest(`/api/clients/${clientId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates)
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies'] });
      toast({
        title: "Configuración guardada",
        description: "Los datos del cliente han sido actualizados correctamente."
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
    updateClient.mutate(formData);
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
              onClick={() => setLocation('/clients')}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver
            </Button>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
                <Building2 className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">Configurar Cliente</h1>
                <p className="text-gray-600">{client?.name}</p>
              </div>
            </div>
            <div className="ml-auto">
              <Badge 
                variant={formData.status === 'active' ? 'default' : 'secondary'}
                className={formData.status === 'active' 
                  ? 'bg-green-500 text-white' 
                  : 'bg-gray-400 text-white'
                }
              >
                {formData.status === 'active' ? 'Activo' : 'Inactivo'}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Configuration */}
            <div className="lg:col-span-2 space-y-6">
              {/* Basic Information */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-5 w-5" />
                    Información Básica
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="client-name">Nombre de la Empresa</Label>
                      <Input
                        id="client-name"
                        value={formData.name}
                        onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Ej: TechStart Solutions"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="client-domain">Dominio Web</Label>
                      <Input
                        id="client-domain"
                        value={formData.domain}
                        onChange={(e) => setFormData(prev => ({ ...prev, domain: e.target.value }))}
                        placeholder="techstart.com"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="client-industry">Industria</Label>
                      <Input
                        id="client-industry"
                        value={formData.industry}
                        onChange={(e) => setFormData(prev => ({ ...prev, industry: e.target.value }))}
                        placeholder="Ej: Tecnología, E-commerce, Salud"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="client-contact">Persona de Contacto</Label>
                      <Input
                        id="client-contact"
                        value={formData.contactPerson}
                        onChange={(e) => setFormData(prev => ({ ...prev, contactPerson: e.target.value }))}
                        placeholder="Nombre del contacto principal"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="client-description">Descripción</Label>
                    <Textarea
                      id="client-description"
                      value={formData.description}
                      onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                      placeholder="Breve descripción de la empresa y sus servicios..."
                      className="min-h-[100px]"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Contact Information */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Mail className="h-5 w-5" />
                    Información de Contacto
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="client-email" className="flex items-center gap-2">
                        <Mail className="h-4 w-4" />
                        Email Principal
                      </Label>
                      <Input
                        id="client-email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                        placeholder="contacto@empresa.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="client-phone" className="flex items-center gap-2">
                        <Phone className="h-4 w-4" />
                        Teléfono
                      </Label>
                      <Input
                        id="client-phone"
                        value={formData.phone}
                        onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                        placeholder="+1 (555) 123-4567"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Save Button */}
              <div className="flex justify-end">
                <Button 
                  onClick={handleSave} 
                  disabled={updateClient.isPending}
                  className="flex items-center gap-2"
                >
                  <Save className="h-4 w-4" />
                  {updateClient.isPending ? 'Guardando...' : 'Guardar Cambios'}
                </Button>
              </div>
            </div>

            {/* Sidebar Info */}
            <div className="space-y-6">
              {/* Status */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Estado del Cliente</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Estado:</span>
                    <Badge variant={formData.status === 'active' ? 'default' : 'secondary'}>
                      {formData.status === 'active' ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Asistentes:</span>
                    <span className="font-medium">{assistants.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Activos:</span>
                    <span className="font-medium">
                      {assistants.filter(a => a.isActive).length}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Assistants */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    Asistentes
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {assistants.length > 0 ? (
                    assistants.map((assistant) => (
                      <div 
                        key={assistant.id} 
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                      >
                        <span className="text-sm font-medium">{assistant.name}</span>
                        <Badge variant={assistant.isActive ? 'default' : 'secondary'}>
                          {assistant.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-gray-500 text-center py-4">
                      No hay asistentes configurados
                    </p>
                  )}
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
                    onClick={() => setLocation(`/client/${clientId}`)}
                  >
                    <Users className="h-4 w-4 mr-2" />
                    Ver Dashboard
                  </Button>
                  <Button 
                    variant="outline" 
                    className="w-full justify-start"
                    onClick={() => setLocation('/add-assistant')}
                  >
                    <Bot className="h-4 w-4 mr-2" />
                    Agregar Asistente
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