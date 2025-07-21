import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save, Upload, Palette, Globe, Mail, Phone, Building, Image } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import Sidebar from "@/components/layout/sidebar";

const AGENCY_ID = 1;

// Enhanced agency schema for configuration
const agencyConfigSchema = z.object({
  name: z.string().min(1, "Nombre requerido"),
  email: z.string().email("Email inválido"),
  description: z.string().optional(),
  logo: z.string().optional(),
  customDomain: z.string().optional(),
  contactEmail: z.string().email("Email inválido").optional().or(z.literal("")),
  contactPhone: z.string().optional(),
  // N8N Configuration
  n8nApiKey: z.string().optional(),
  n8nBaseUrl: z.string().optional(),
  // Branding colors
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Color hexadecimal válido requerido"),
  secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Color hexadecimal válido requerido"),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Color hexadecimal válido requerido"),
  backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Color hexadecimal válido requerido"),
  textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Color hexadecimal válido requerido")
});

type AgencyConfigData = z.infer<typeof agencyConfigSchema>;

export default function AgencySettings() {
  const { toast } = useToast();
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const form = useForm<AgencyConfigData>({
    resolver: zodResolver(agencyConfigSchema),
    defaultValues: {
      name: "",
      email: "",
      description: "",
      logo: "",
      customDomain: "",
      contactEmail: "",
      contactPhone: "",
      n8nApiKey: "",
      n8nBaseUrl: "https://n8n.replyhub.io",
      primaryColor: "#2563eb",
      secondaryColor: "#64748b", 
      accentColor: "#059669",
      backgroundColor: "#f8fafc",
      textColor: "#1e293b"
    }
  });

  // Fetch agency data
  const { data: agency, isLoading } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}`);
      if (!response.ok) throw new Error('Error al cargar la agencia');
      const data = await response.json();
      
      // Update form with fetched data
      const formData = {
        name: data.name || '',
        email: data.email || '',
        description: data.description || '',
        logo: data.logo || '',
        customDomain: data.customDomain || '',
        contactEmail: data.contactEmail || '',
        contactPhone: data.contactPhone || '',
        n8nApiKey: data.n8nApiKey || '',
        n8nBaseUrl: data.n8nBaseUrl || 'https://n8n.replyhub.io',
        primaryColor: data.primaryColor || '#2563eb',
        secondaryColor: data.secondaryColor || '#64748b',
        accentColor: data.accentColor || '#059669',
        backgroundColor: data.backgroundColor || '#f8fafc',
        textColor: data.textColor || '#1e293b'
      };
      
      form.reset(formData);
      
      // Set logo preview if exists
      if (data.logo) {
        setLogoPreview(data.logo);
      }
      
      return data;
    }
  });

  // Update agency mutation
  const updateAgency = useMutation({
    mutationFn: async (data: AgencyConfigData) => {
      return apiRequest("PATCH", `/api/agencies/${AGENCY_ID}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/agencies'] });
      toast({
        title: "Configuración guardada",
        description: "Los datos de tu agencia han sido actualizados correctamente."
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive"
      });
    }
  });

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

  const handleSubmit = (data: AgencyConfigData) => {
    updateAgency.mutate(data);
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
      
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-white shadow-sm border-b border-gray-200">
          <div className="px-6 py-4">
            <h1 className="text-2xl font-bold text-gray-900">Configuraciones</h1>
            <p className="text-gray-600">Administra la configuración de tu agencia y preferencias</p>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          <div className="max-w-4xl mx-auto">
            <Tabs defaultValue="profile" className="space-y-6">
              <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="profile" className="flex items-center gap-2">
                  <Building className="h-4 w-4" />
                  Perfil
                </TabsTrigger>
                <TabsTrigger value="n8n" className="flex items-center gap-2">
                  <Globe className="h-4 w-4" />
                  N8N API
                </TabsTrigger>
                <TabsTrigger value="branding" className="flex items-center gap-2">
                  <Palette className="h-4 w-4" />
                  Colores
                </TabsTrigger>
                <TabsTrigger value="domain" className="flex items-center gap-2">
                  <Globe className="h-4 w-4" />
                  Dominio
                </TabsTrigger>
                <TabsTrigger value="notifications" className="flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Notificaciones
                </TabsTrigger>
              </TabsList>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
                  
                  <TabsContent value="profile" className="space-y-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Building className="h-5 w-5" />
                          Perfil de Agencia
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        
                        {/* Logo Upload */}
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700">Logo de la Agencia</label>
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
                                      <p className="text-sm text-gray-500">Subir Logo</p>
                                      <p className="text-xs text-gray-400">PNG, JPG (máx. 2MB)</p>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Nombre de la Agencia</FormLabel>
                                <FormControl>
                                  <Input placeholder="Reply Hub" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Email Principal</FormLabel>
                                <FormControl>
                                  <Input placeholder="admin@replyhub.io" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="contactEmail"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Email de Contacto</FormLabel>
                                <FormControl>
                                  <Input placeholder="contacto@replyhub.io" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="contactPhone"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Teléfono</FormLabel>
                                <FormControl>
                                  <Input placeholder="+1 (555) 123-4567" {...field} />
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
                                  placeholder="Agencia digital especializada en soluciones de IA"
                                  className="resize-none" 
                                  rows={3}
                                  {...field} 
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="branding" className="space-y-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Palette className="h-5 w-5" />
                          Colores de Marca
                        </CardTitle>
                        <p className="text-sm text-gray-600">
                          Estos colores se aplicarán en el dashboard de tus clientes para mantener tu identidad de marca
                        </p>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          
                          <FormField
                            control={form.control}
                            name="primaryColor"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Color Primario</FormLabel>
                                <div className="flex gap-2">
                                  <FormControl>
                                    <Input 
                                      type="color"
                                      className="w-16 h-10 p-1 border rounded cursor-pointer"
                                      {...field} 
                                    />
                                  </FormControl>
                                  <FormControl>
                                    <Input 
                                      placeholder="#2563eb"
                                      className="flex-1"
                                      {...field} 
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="accentColor"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Color de Acento</FormLabel>
                                <div className="flex gap-2">
                                  <FormControl>
                                    <Input 
                                      type="color"
                                      className="w-16 h-10 p-1 border rounded cursor-pointer"
                                      {...field} 
                                    />
                                  </FormControl>
                                  <FormControl>
                                    <Input 
                                      placeholder="#059669"
                                      className="flex-1"
                                      {...field} 
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="secondaryColor"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Color Secundario</FormLabel>
                                <div className="flex gap-2">
                                  <FormControl>
                                    <Input 
                                      type="color"
                                      className="w-16 h-10 p-1 border rounded cursor-pointer"
                                      {...field} 
                                    />
                                  </FormControl>
                                  <FormControl>
                                    <Input 
                                      placeholder="#64748b"
                                      className="flex-1"
                                      {...field} 
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="backgroundColor"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Color de Fondo</FormLabel>
                                <div className="flex gap-2">
                                  <FormControl>
                                    <Input 
                                      type="color"
                                      className="w-16 h-10 p-1 border rounded cursor-pointer"
                                      {...field} 
                                    />
                                  </FormControl>
                                  <FormControl>
                                    <Input 
                                      placeholder="#f8fafc"
                                      className="flex-1"
                                      {...field} 
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="textColor"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Color de Texto</FormLabel>
                                <div className="flex gap-2">
                                  <FormControl>
                                    <Input 
                                      type="color"
                                      className="w-16 h-10 p-1 border rounded cursor-pointer"
                                      {...field} 
                                    />
                                  </FormControl>
                                  <FormControl>
                                    <Input 
                                      placeholder="#1e293b"
                                      className="flex-1"
                                      {...field} 
                                    />
                                  </FormControl>
                                </div>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        {/* Color Preview */}
                        <div className="mt-6 p-4 rounded-lg border" style={{ 
                          backgroundColor: form.watch('backgroundColor'),
                          color: form.watch('textColor')
                        }}>
                          <h3 className="font-medium mb-2">Vista Previa</h3>
                          <div className="flex gap-2 mb-3">
                            <div 
                              className="w-4 h-4 rounded"
                              style={{ backgroundColor: form.watch('primaryColor') }}
                            />
                            <div 
                              className="w-4 h-4 rounded"
                              style={{ backgroundColor: form.watch('accentColor') }}
                            />
                            <div 
                              className="w-4 h-4 rounded"
                              style={{ backgroundColor: form.watch('secondaryColor') }}
                            />
                          </div>
                          <p className="text-sm">
                            Así se verán los colores en el dashboard de tus clientes
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="domain" className="space-y-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Globe className="h-5 w-5" />
                          Dominio Personalizado
                        </CardTitle>
                        <p className="text-sm text-gray-600">
                          Configura un dominio personalizado para que tus clientes accedan con tu marca
                        </p>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        <FormField
                          control={form.control}
                          name="customDomain"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Dominio Principal</FormLabel>
                              <FormControl>
                                <Input 
                                  placeholder="replyhub.io"
                                  {...field} 
                                />
                              </FormControl>
                              <p className="text-xs text-gray-500">
                                Los clientes accederán a: https://tu-dominio.com/login
                              </p>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                          <h4 className="font-medium text-blue-900 mb-2">Configuración DNS</h4>
                          <p className="text-sm text-blue-800">
                            Para usar tu dominio personalizado, agrega estos registros DNS:
                          </p>
                          <div className="mt-2 text-xs font-mono bg-blue-100 p-2 rounded">
                            <div>Tipo: CNAME</div>
                            <div>Nombre: @</div>
                            <div>Valor: chatbridge.replit.app</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="notifications">
                    <Card>
                      <CardHeader>
                        <CardTitle>Notificaciones</CardTitle>
                        <p className="text-sm text-gray-600">
                          Configuración de notificaciones (próximamente)
                        </p>
                      </CardHeader>
                      <CardContent>
                        <div className="text-center py-8 text-gray-500">
                          <Mail className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                          <p>Configuraciones de notificación próximamente disponibles</p>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <div className="flex justify-end pt-6">
                    <Button 
                      type="submit" 
                      disabled={updateAgency.isPending}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      {updateAgency.isPending ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                          Guardando...
                        </>
                      ) : (
                        <>
                          <Save className="mr-2 h-4 w-4" />
                          Guardar Cambios
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </Form>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}