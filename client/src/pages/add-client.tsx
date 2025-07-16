import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link, useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertClientSchema } from "@shared/schema";

const AGENCY_ID = 1; // Mock agency ID

export default function AddClient() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [generatedPassword, setGeneratedPassword] = useState("");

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

  const generatePassword = () => {
    const password = Math.random().toString(36).substring(2, 10).toUpperCase();
    setGeneratedPassword(password);
    return password;
  };

  const handleSubmit = async (data: any) => {
    try {
      const clientData = {
        ...data,
        agencyId: AGENCY_ID
      };
      
      await apiRequest("POST", "/api/clients", clientData);
      
      toast({ 
        title: "Cliente agregado exitosamente",
        description: "El cliente ha sido creado y puede acceder con la contraseña generada"
      });
      
      setLocation("/");
    } catch (error) {
      console.error("Error creating client:", error);
      toast({ 
        title: "Error al agregar cliente", 
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive" 
      });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-16">
            <Link href="/">
              <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-600 mr-4">
                <ArrowLeft className="h-4 w-4" />
                Volver al Dashboard
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Agregar Nuevo Cliente</h1>
              <p className="text-sm text-gray-500">Complete la información del cliente</p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Client Information Form */}
          <Card>
            <CardHeader>
              <CardTitle>Información del Cliente</CardTitle>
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
                          <Input placeholder="Ej: Tech Solutions SA" {...field} />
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
                          <Input type="email" placeholder="contact@empresa.com" {...field} />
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
                        <FormLabel>Dominio</FormLabel>
                        <FormControl>
                          <Input placeholder="empresa.com" {...field} />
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
                    <Button type="submit">Crear Cliente</Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Access Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                🔑 Información de Acceso
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-gray-700">Contraseña Generada</label>
                  <div className="mt-1 flex">
                    <Input 
                      value={generatedPassword} 
                      readOnly 
                      placeholder="Haga clic en generar"
                      className="flex-1"
                    />
                    <Button 
                      type="button"
                      variant="outline"
                      className="ml-2"
                      onClick={() => {
                        const newPassword = generatePassword();
                        navigator.clipboard.writeText(newPassword);
                        toast({ title: "Contraseña copiada al portapapeles" });
                      }}
                    >
                      Copiar
                    </Button>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    El cliente puede usar esta contraseña para acceder a su dashboard
                  </p>
                </div>

                <div className="bg-blue-50 p-4 rounded-lg">
                  <h4 className="text-sm font-medium text-blue-900 mb-2">Instrucciones para el Cliente</h4>
                  <ul className="text-xs text-blue-800 space-y-1">
                    <li>• Puede acceder usando el enlace directo proporcionado</li>
                    <li>• O ingresar manualmente con su email y la contraseña generada</li>
                    <li>• Desde su dashboard podrá gestionar sus asistentes y conversaciones</li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}