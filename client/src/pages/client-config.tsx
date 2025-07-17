import { useState, useEffect } from "react";
import { useParams, useLocation, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, Eye, Copy, Save, Plus, Settings, Users, Globe, Mail, Phone, Building, User, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { insertClientSchema, Client } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";

const AGENCY_ID = 1;

export default function ClientConfig() {
  const params = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const clientId = params.id ? parseInt(params.id as string) : null;
  const isEditMode = clientId !== null;
  
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm({
    resolver: zodResolver(insertClientSchema),
    defaultValues: {
      agencyId: AGENCY_ID,
      name: "",
      domain: "",
      email: "",
      status: "active" as const
    }
  });

  // Fetch client data for edit mode
  const { data: client, isLoading } = useQuery({
    queryKey: ['/api/clients', clientId],
    queryFn: async () => {
      if (!clientId) return null;
      const response = await fetch(`/api/clients/${clientId}`);
      if (!response.ok) throw new Error('Error al cargar el cliente');
      const data = await response.json();
      
      // Update form with fetched data
      form.reset({
        agencyId: data.agencyId,
        name: data.name || '',
        domain: data.domain || '',
        email: data.email || '',
        status: data.status || 'active'
      });
      
      return data;
    },
    enabled: isEditMode
  });

  // Fetch client assistants for edit mode
  const { data: assistants = [] } = useQuery({
    queryKey: ['/api/clients', clientId, 'assistants'],
    queryFn: async () => {
      if (!clientId) return [];
      const response = await fetch(`/api/clients/${clientId}/assistants`);
      if (!response.ok) throw new Error('Error al cargar los asistentes');
      return response.json();
    },
    enabled: isEditMode
  });

  // Create/Update client mutation
  const saveClient = useMutation({
    mutationFn: async (data: any) => {
      if (isEditMode) {
        return apiRequest("PATCH", `/api/clients/${clientId}`, data);
      } else {
        return apiRequest("POST", "/api/clients", data);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies'] });
      
      toast({
        title: isEditMode ? "Cliente actualizado" : "Cliente creado",
        description: isEditMode 
          ? "Los datos del cliente han sido actualizados correctamente."
          : "El cliente ha sido creado exitosamente y puede acceder con la contraseña generada."
      });
      
      setLocation("/clients");
    },
    onError: (error) => {
      console.error("Error saving client:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive"
      });
    }
  });

  const generatePassword = () => {
    const password = Math.random().toString(36).substring(2, 10).toUpperCase();
    setGeneratedPassword(password);
    setShowPassword(true);
    return password;
  };

  const copyPassword = () => {
    navigator.clipboard.writeText(generatedPassword);
    toast({
      title: "Contraseña copiada",
      description: "La contraseña ha sido copiada al portapapeles"
    });
  };

  const handleSubmit = (data: any) => {
    const clientData = {
      ...data,
      agencyId: AGENCY_ID
    };
    
    if (!isEditMode) {
      generatePassword();
    }
    
    saveClient.mutate(clientData);
  };

  if (isEditMode && isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando configuración del cliente...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <Link href="/clients">
                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-600 mr-4">
                  <ArrowLeft className="h-4 w-4" />
                  Volver a Clientes
                </Button>
              </Link>
              <div>
                <h1 className="text-lg font-semibold text-gray-900">
                  {isEditMode ? "Configurar Cliente" : "Agregar Nuevo Cliente"}
                </h1>
                <p className="text-sm text-gray-500">
                  {isEditMode 
                    ? "Editar información y configuración del cliente"
                    : "Complete la información del nuevo cliente"
                  }
                </p>
              </div>
            </div>
            
            {isEditMode && client && (
              <div className="flex items-center gap-3">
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
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Client Information Form */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building className="h-5 w-5" />
                Información del Cliente
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre de la Empresa</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="Ej: TechStart Solutions" 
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
                    name="domain"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dominio Web</FormLabel>
                        <FormControl>
                          <div className="flex items-center">
                            <Globe className="h-4 w-4 text-gray-400 mr-2" />
                            <Input 
                              placeholder="Ej: techstart.com" 
                              {...field} 
                              className="focus:ring-blue-500 focus:border-blue-500"
                            />
                          </div>
                        </FormControl>
                        <FormDescription>
                          Dominio donde se implementará el widget
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email de Contacto</FormLabel>
                        <FormControl>
                          <div className="flex items-center">
                            <Mail className="h-4 w-4 text-gray-400 mr-2" />
                            <Input 
                              type="email" 
                              placeholder="Ej: contacto@techstart.com" 
                              {...field} 
                              className="focus:ring-blue-500 focus:border-blue-500"
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Estado del Cliente</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Seleccionar estado" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="active">Activo</SelectItem>
                            <SelectItem value="inactive">Inactivo</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button 
                    type="submit" 
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                    disabled={saveClient.isPending}
                  >
                    {saveClient.isPending ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        {isEditMode ? "Actualizando..." : "Creando..."}
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4 mr-2" />
                        {isEditMode ? "Actualizar Cliente" : "Crear Cliente"}
                      </>
                    )}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Access Information or Assistant Management */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {isEditMode ? (
                  <>
                    <Settings className="h-5 w-5" />
                    Gestión de Asistentes
                  </>
                ) : (
                  <>
                    <User className="h-5 w-5" />
                    Información de Acceso
                  </>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isEditMode ? (
                <div className="space-y-4">
                  {/* Assistants List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium text-gray-900">Asistentes Configurados</h3>
                      <Badge variant="outline" className="text-blue-600 border-blue-600">
                        {assistants.length} asistente{assistants.length !== 1 ? 's' : ''}
                      </Badge>
                    </div>
                    
                    {assistants.length > 0 ? (
                      <div className="space-y-2">
                        {assistants.map((assistant: any) => (
                          <div key={assistant.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                                <Users className="h-4 w-4 text-blue-600" />
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{assistant.name}</p>
                                <p className="text-sm text-gray-500">
                                  {assistant.isActive ? 'Activo' : 'Inactivo'}
                                </p>
                              </div>
                            </div>
                            <Link href={`/assistant/${assistant.id}/configure`}>
                              <Button variant="outline" size="sm">
                                <Settings className="h-4 w-4 mr-1" />
                                Configurar
                              </Button>
                            </Link>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        <Users className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                        <p>No hay asistentes configurados</p>
                        <p className="text-sm">Agregue un asistente para comenzar</p>
                      </div>
                    )}
                  </div>

                  <Link href="/add-assistant" className="block">
                    <Button className="w-full bg-green-600 hover:bg-green-700 text-white">
                      <Plus className="h-4 w-4 mr-2" />
                      Agregar Nuevo Asistente
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      Una vez creado el cliente, se generará una contraseña de acceso que deberá proporcionarle para que pueda acceder a su dashboard.
                    </AlertDescription>
                  </Alert>
                  
                  {generatedPassword && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-medium text-green-800">
                          Contraseña Generada
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={copyPassword}
                          className="text-green-600 border-green-600 hover:bg-green-50"
                        >
                          <Copy className="h-4 w-4 mr-1" />
                          Copiar
                        </Button>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          value={generatedPassword}
                          type={showPassword ? "text" : "password"}
                          readOnly
                          className="bg-white border-green-300 text-green-800 font-mono"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowPassword(!showPassword)}
                          className="text-green-600 border-green-600 hover:bg-green-50"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="text-xs text-green-700 mt-2">
                        Guarde esta contraseña de forma segura. El cliente la necesitará para acceder a su dashboard.
                      </p>
                    </div>
                  )}
                  
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h3 className="font-medium text-blue-900 mb-2">Siguientes Pasos</h3>
                    <ul className="text-sm text-blue-800 space-y-1">
                      <li>• Crear el cliente y generar contraseña de acceso</li>
                      <li>• Configurar asistentes de IA para el cliente</li>
                      <li>• Personalizar widgets para su sitio web</li>
                      <li>• Proporcionar código de integración</li>
                    </ul>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}