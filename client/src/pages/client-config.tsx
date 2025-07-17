import { useState, useEffect } from "react";
import { useParams, useLocation, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, Eye, EyeOff, Copy, Save, Plus, Settings, Users, Globe, Mail, Phone, Building, User, AlertCircle, Upload, Info, Key } from "lucide-react";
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
import { z } from "zod";

const AGENCY_ID = 1;

// Extended form schema with additional fields
const clientFormSchema = insertClientSchema.extend({
  phone: z.string().optional(),
  industry: z.string().optional(),
  contactPerson: z.string().optional(),
  description: z.string().optional(),
  logo: z.string().optional(),
  dashboardEmail: z.string().email("Email inválido").optional(),
  dashboardPassword: z.string().min(6, "Mínimo 6 caracteres").optional(),
});

type ClientFormData = z.infer<typeof clientFormSchema>;

export default function ClientConfig() {
  const params = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const clientId = params.id ? parseInt(params.id as string) : null;
  const isEditMode = clientId !== null;
  
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const form = useForm<ClientFormData>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      agencyId: AGENCY_ID,
      name: "",
      domain: "",
      email: "",
      phone: "",
      industry: "",
      contactPerson: "",
      description: "",
      logo: "",
      dashboardEmail: "",
      dashboardPassword: "",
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
        phone: data.phone || '',
        industry: data.industry || '',
        contactPerson: data.contactPerson || '',
        description: data.description || '',
        logo: data.logo || '',
        dashboardEmail: data.dashboardEmail || '',
        dashboardPassword: data.dashboardPassword || '',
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
    form.setValue('dashboardPassword', password);
    return password;
  };

  const copyPassword = () => {
    const passwordToCopy = form.getValues('dashboardPassword') || generatedPassword;
    navigator.clipboard.writeText(passwordToCopy);
    toast({
      title: "Contraseña copiada",
      description: "La contraseña ha sido copiada al portapapeles"
    });
  };

  const handleSubmit = (data: ClientFormData) => {
    const clientData = {
      ...data,
      agencyId: AGENCY_ID
    };
    
    if (!isEditMode && !data.dashboardPassword) {
      clientData.dashboardPassword = generatePassword();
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
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-16">
            <Link href="/clients">
              <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-600 mr-4">
                <ArrowLeft className="h-4 w-4" />
                Volver
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-gray-900">
                Configurar Cliente
              </h1>
              <p className="text-sm text-gray-500">
                {isEditMode ? "Editar información del cliente" : "Nuevo Cliente"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
            
            {/* Información Básica */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building className="h-5 w-5" />
                  Información Básica
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                
                {/* Logo Upload */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Logo de la Empresa</label>
                  <div className="flex items-center justify-center w-full h-32 border-2 border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors">
                    <div className="text-center">
                      <Upload className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                      <p className="text-sm text-gray-500">Sin archivos seleccionados</p>
                      <p className="text-xs text-gray-400">Formatos: JPG, PNG, SVG (máx. 2MB)</p>
                    </div>
                  </div>
                </div>

                {/* Two column layout */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre de la Empresa</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="TechStart Solutions" 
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
                          <Input 
                            placeholder="techstart.com" 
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
                    name="industry"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Industria</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Ej: Tecnología, E-commerce, Salud" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Tecnología">Tecnología</SelectItem>
                            <SelectItem value="E-commerce">E-commerce</SelectItem>
                            <SelectItem value="Salud">Salud</SelectItem>
                            <SelectItem value="Finanzas">Finanzas</SelectItem>
                            <SelectItem value="Educación">Educación</SelectItem>
                            <SelectItem value="Retail">Retail</SelectItem>
                            <SelectItem value="Servicios">Servicios</SelectItem>
                            <SelectItem value="Manufactura">Manufactura</SelectItem>
                            <SelectItem value="Otro">Otro</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactPerson"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Persona de Contacto</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="Nombre del contacto principal" 
                            {...field} 
                            className="focus:ring-blue-500 focus:border-blue-500"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descripción</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Breve descripción de la empresa y sus servicios..." 
                          {...field} 
                          rows={4}
                          className="focus:ring-blue-500 focus:border-blue-500"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            {/* Información de Contacto */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-5 w-5" />
                  Información de Contacto
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email Principal</FormLabel>
                        <FormControl>
                          <Input 
                            type="email" 
                            placeholder="contacto@techstart.com" 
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
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Teléfono</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="+1 (555) 123-4567" 
                            {...field} 
                            className="focus:ring-blue-500 focus:border-blue-500"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Acceso al Dashboard */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Key className="h-5 w-5" />
                  Acceso al Dashboard
                </CardTitle>
                <p className="text-sm text-gray-500">
                  Credenciales que el cliente usará para acceder a su dashboard
                </p>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="dashboardEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email de Acceso</FormLabel>
                      <FormControl>
                        <Input 
                          type="email" 
                          placeholder="cliente@dashboard.com" 
                          {...field} 
                          className="focus:ring-blue-500 focus:border-blue-500"
                        />
                      </FormControl>
                      <FormDescription>
                        Este email será usado para el login del cliente al dashboard
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="dashboardPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Contraseña</FormLabel>
                        <FormControl>
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <Input 
                                type={showPassword ? "text" : "password"}
                                placeholder="Contraseña segura" 
                                {...field} 
                                className="focus:ring-blue-500 focus:border-blue-500"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setShowPassword(!showPassword)}
                              >
                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </Button>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={generatePassword}
                              className="text-blue-600 border-blue-600 hover:bg-blue-50"
                            >
                              <Key className="h-4 w-4 mr-1" />
                              Generar Contraseña
                            </Button>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dashboardPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Confirmar Contraseña</FormLabel>
                        <FormControl>
                          <div className="flex items-center gap-2">
                            <Input 
                              type={showConfirmPassword ? "text" : "password"}
                              placeholder="Confirme contraseña" 
                              value={field.value || ""}
                              onChange={() => {}} // Controlled by main password field
                              className="focus:ring-blue-500 focus:border-blue-500"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            >
                              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </Button>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <Alert className="bg-blue-50 border-blue-200">
                  <Info className="h-4 w-4" />
                  <AlertDescription className="text-blue-800">
                    <strong>Información sobre el acceso:</strong> El cliente usará estas credenciales para acceder a su dashboard personalizado. 
                    Asegúrate de compartir esta información de forma segura.
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>

            {/* Actions */}
            <div className="flex justify-end">
              <Button 
                type="submit" 
                className="bg-blue-600 hover:bg-blue-700 text-white px-8"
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
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
}