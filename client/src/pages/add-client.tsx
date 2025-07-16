
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Key, Link as LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { insertClientSchema } from "@shared/schema";
import { Link, useLocation } from "wouter";
import Navbar from "@/components/layout/navbar";

// Mock agency ID - in real app this would come from auth
const AGENCY_ID = 1;

export default function AddClient() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [generatedPassword, setGeneratedPassword] = useState<string>("");
  const [accessLink, setAccessLink] = useState<string>("");

  const form = useForm({
    resolver: zodResolver(insertClientSchema.extend({
      agencyId: insertClientSchema.shape.agencyId.default(AGENCY_ID)
    })),
    defaultValues: {
      agencyId: AGENCY_ID,
      name: "",
      email: "",
      status: "active",
      domain: null,
      password: null
    }
  });

  const generatePassword = () => {
    const password = Math.random().toString(36).slice(-8).toUpperCase();
    setGeneratedPassword(password);
    return password;
  };

  const generateAccessLink = (clientId: number) => {
    const baseUrl = window.location.origin;
    const token = btoa(`client_${clientId}_${Date.now()}`);
    return `${baseUrl}/client-access/${token}`;
  };

  const handleSubmit = async (data: any) => {
    try {
      const password = generatePassword();
      const clientData = {
        agencyId: AGENCY_ID,
        name: data.name,
        email: data.email,
        status: data.status,
        password: password, // This would be hashed in a real implementation
        domain: null // Domain is not required for now
      };

      const client = await apiRequest("POST", "/api/clients", clientData);
      
      const link = generateAccessLink(client.id);
      setAccessLink(link);
      
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/agencies', AGENCY_ID, 'stats'] });
      
      toast({ title: "Cliente agregado exitosamente" });
    } catch (error) {
      toast({ 
        title: "Error al agregar cliente", 
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive" 
      });
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copiado al portapapeles" });
    } catch (error) {
      toast({ title: "Error al copiar", variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center">
            <Link href="/">
              <Button variant="ghost" size="sm" className="mr-4">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Volver al Dashboard
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Agregar Nuevo Cliente</h1>
              <p className="mt-2 text-gray-600">Complete la información del cliente</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Client Form */}
          <Card>
            <CardHeader>
              <CardTitle>Información del Cliente</CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre de la Empresa</FormLabel>
                        <FormControl>
                          <Input placeholder="Ej: TechStart Solutions" {...field} />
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
                        <FormLabel>Email de Contacto</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="contacto@empresa.com" {...field} />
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
                        <FormLabel>Estado</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="active">Activo</SelectItem>
                            <SelectItem value="inactive">Inactivo</SelectItem>
                            <SelectItem value="pending">Pendiente</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex justify-end space-x-2">
                    <Link href="/">
                      <Button type="button" variant="outline">
                        Cancelar
                      </Button>
                    </Link>
                    <Button type="submit">
                      Crear Cliente
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Access Information */}
          {(generatedPassword || accessLink) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Key className="h-5 w-5 mr-2" />
                  Información de Acceso
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {generatedPassword && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Contraseña Generada
                    </label>
                    <div className="flex space-x-2">
                      <Input 
                        value={generatedPassword} 
                        readOnly 
                        className="font-mono bg-gray-50"
                      />
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => copyToClipboard(generatedPassword)}
                      >
                        Copiar
                      </Button>
                    </div>
                    <p className="text-sm text-gray-500 mt-1">
                      El cliente puede usar esta contraseña para acceder a su dashboard
                    </p>
                  </div>
                )}

                {accessLink && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Enlace de Acceso Directo
                    </label>
                    <div className="flex space-x-2">
                      <Input 
                        value={accessLink} 
                        readOnly 
                        className="font-mono bg-gray-50 text-xs"
                      />
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => copyToClipboard(accessLink)}
                      >
                        <LinkIcon className="h-4 w-4" />
                      </Button>
                    </div>
                    <p className="text-sm text-gray-500 mt-1">
                      Alternativamente, el cliente puede usar este enlace para acceso directo
                    </p>
                  </div>
                )}

                <div className="bg-blue-50 p-4 rounded-md">
                  <h4 className="font-medium text-blue-900">Instrucciones para el Cliente</h4>
                  <ul className="mt-2 text-sm text-blue-700 space-y-1">
                    <li>• Puede acceder usando el enlace directo proporcionado</li>
                    <li>• O ingresar manualmente con su email y la contraseña generada</li>
                    <li>• Desde su dashboard podrá gestionar sus asistentes y conversaciones</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
