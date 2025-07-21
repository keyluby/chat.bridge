import { useState, useEffect } from "react";
import { useParams, useLocation, Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, Eye, EyeOff, Copy, Save, Plus, Settings, Users, Globe, Mail, Phone, Building, User, AlertCircle, Upload, Info, Key, Bot, Minus, X } from "lucide-react";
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
}).refine((data) => {
  // Make required fields actually required
  return data.name && data.domain && data.email;
}, {
  message: "Nombre, dominio y email son requeridos"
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
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [uploadingLogo, setUploadingLogo] = useState(false);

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
      
      // Update form with fetched data - reset completely with proper defaults
      const formData = {
        agencyId: data.agencyId || AGENCY_ID,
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
      };
      
      console.log('Loading client data:', data); // Debug log
      console.log('Form data to set:', formData); // Debug log
      
      form.reset(formData);
      
      // Set logo preview if exists
      if (data.logo) {
        setLogoPreview(data.logo);
      }
      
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

  // Fetch all assistants for association management
  const { data: allAssistants = [] } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'assistants'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/assistants`);
      if (!response.ok) throw new Error('Error al cargar todos los asistentes');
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

  // Associate assistant with client mutation
  const associateAssistant = useMutation({
    mutationFn: async (assistantId: number) => {
      return apiRequest("PATCH", `/api/assistants/${assistantId}`, { clientId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'assistants'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'assistants'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies'] });
      toast({
        title: "Asistente asociado",
        description: "El asistente ha sido asociado al cliente correctamente."
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudo asociar el asistente al cliente.",
        variant: "destructive"
      });
    }
  });

  // Disassociate assistant from client mutation
  const disassociateAssistant = useMutation({
    mutationFn: async (assistantId: number) => {
      return apiRequest("PATCH", `/api/assistants/${assistantId}`, { clientId: null });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/clients', clientId, 'assistants'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'assistants'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies'] });
      toast({
        title: "Asistente desasociado",
        description: "El asistente ha sido desasociado del cliente correctamente."
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "No se pudo desasociar el asistente del cliente.",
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

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Error",
        description: "Por favor selecciona un archivo de imagen válido",
        variant: "destructive"
      });
      return;
    }

    // Validate file size (2MB max)
    if (file.size > 2 * 1024 * 1024) {
      toast({
        title: "Error",
        description: "El archivo es muy grande. Máximo 2MB permitido",
        variant: "destructive"
      });
      return;
    }

    setUploadingLogo(true);
    
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setLogoPreview(result);
      form.setValue('logo', result);
      setUploadingLogo(false);
      
      toast({
        title: "Logo cargado",
        description: "El logo ha sido cargado exitosamente"
      });
    };
    
    reader.onerror = () => {
      setUploadingLogo(false);
      toast({
        title: "Error",
        description: "Error al cargar el archivo",
        variant: "destructive"
      });
    };
    
    reader.readAsDataURL(file);
  };

  const handleSubmit = (data: ClientFormData) => {
    const clientData = {
      ...data,
      agencyId: AGENCY_ID
    };
    
    if (!isEditMode && !data.dashboardPassword) {
      clientData.dashboardPassword = generatePassword();
    }
    
    console.log('Sending client data:', clientData); // Debug log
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
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      disabled={uploadingLogo}
                    />
                    <div className="flex items-center justify-center w-full h-32 border-2 border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors">
                      {logoPreview ? (
                        <div className="flex items-center gap-3">
                          <img 
                            src={logoPreview} 
                            alt="Logo preview" 
                            className="h-20 w-20 object-contain rounded-lg"
                          />
                          <div className="text-center">
                            <p className="text-sm text-gray-700 font-medium">Logo cargado</p>
                            <p className="text-xs text-gray-500">Click para cambiar</p>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center">
                          {uploadingLogo ? (
                            <>
                              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
                              <p className="text-sm text-gray-500">Cargando...</p>
                            </>
                          ) : (
                            <>
                              <Upload className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                              <p className="text-sm text-gray-500">Sin archivos seleccionados</p>
                              <p className="text-xs text-gray-400">Formatos: JPG, PNG, SVG (máx. 2MB)</p>
                            </>
                          )}
                        </div>
                      )}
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
                        <FormLabel>Nombre de la Empresa <span className="text-red-500">*</span></FormLabel>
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
                        <FormLabel>Dominio Web <span className="text-red-500">*</span></FormLabel>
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
                        <FormLabel>Email Principal <span className="text-red-500">*</span></FormLabel>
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

            {/* Gestión de Asistentes - Solo para modo edición */}
            {isEditMode && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    Asistentes Asociados
                  </CardTitle>
                  <p className="text-sm text-gray-500">
                    Gestiona qué asistentes de IA están asociados a este cliente
                  </p>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Asistentes actualmente asociados */}
                  <div>
                    <h4 className="font-medium text-gray-900 mb-3">Asistentes del Cliente</h4>
                    {assistants.length > 0 ? (
                      <div className="grid gap-3">
                        {assistants.map((assistant: any) => (
                          <div key={assistant.id} className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center">
                                {assistant.logo ? (
                                  <img 
                                    src={assistant.logo} 
                                    alt={assistant.name} 
                                    className="w-full h-full object-cover rounded-full"
                                  />
                                ) : (
                                  <Bot className="h-5 w-5 text-white" />
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{assistant.name}</p>
                                <p className="text-sm text-gray-600">
                                  {assistant.isActive ? 'Activo' : 'Inactivo'}
                                </p>
                              </div>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => disassociateAssistant.mutate(assistant.id)}
                              disabled={disassociateAssistant.isPending}
                              className="text-red-600 border-red-300 hover:bg-red-50"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        <Bot className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                        <p>No hay asistentes asociados a este cliente</p>
                      </div>
                    )}
                  </div>

                  {/* Asistentes disponibles para asociar */}
                  <div>
                    <h4 className="font-medium text-gray-900 mb-3">Asistentes Disponibles</h4>
                    {allAssistants.filter((assistant: any) => !assistant.clientId || assistant.clientId === null).length > 0 ? (
                      <div className="grid gap-3">
                        {allAssistants
                          .filter((assistant: any) => !assistant.clientId || assistant.clientId === null)
                          .map((assistant: any) => (
                            <div key={assistant.id} className="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-lg">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-gray-400 rounded-full flex items-center justify-center">
                                  {assistant.logo ? (
                                    <img 
                                      src={assistant.logo} 
                                      alt={assistant.name} 
                                      className="w-full h-full object-cover rounded-full"
                                    />
                                  ) : (
                                    <Bot className="h-5 w-5 text-white" />
                                  )}
                                </div>
                                <div>
                                  <p className="font-medium text-gray-900">{assistant.name}</p>
                                  <p className="text-sm text-gray-600">Sin asociar</p>
                                </div>
                              </div>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => associateAssistant.mutate(assistant.id)}
                                disabled={associateAssistant.isPending}
                                className="text-green-600 border-green-300 hover:bg-green-50"
                              >
                                <Plus className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <div className="text-center py-4 text-gray-500">
                        <p className="text-sm">No hay asistentes disponibles para asociar</p>
                      </div>
                    )}
                  </div>

                  <Alert className="bg-blue-50 border-blue-200">
                    <Info className="h-4 w-4" />
                    <AlertDescription className="text-blue-800">
                      <strong>Información:</strong> Los asistentes asociados a este cliente podrán recibir mensajes 
                      de los widgets configurados para este cliente. Puedes asociar o desasociar asistentes en cualquier momento.
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>
            )}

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

                  <div>
                    <FormLabel>Confirmar Contraseña</FormLabel>
                    <div className="flex items-center gap-2">
                      <Input 
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Confirme contraseña" 
                        value={form.watch('dashboardPassword') || ""}
                        readOnly
                        className="focus:ring-blue-500 focus:border-blue-500 bg-gray-50"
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
                    <p className="text-xs text-gray-500 mt-1">Se mostrará automáticamente la misma contraseña</p>
                  </div>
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