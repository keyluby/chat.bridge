import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Key, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

const loginSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(1, "Contraseña requerida")
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function ClientLogin() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: ""
    }
  });

  const handleLogin = async (data: LoginFormData) => {
    setIsLoading(true);
    
    try {
      const response = await apiRequest("POST", "/api/auth/client/login", data);
      const result = await response.json();
      
      if (result.success) {
        // Store client info in sessionStorage using consistent key
        const clientData = {
          clientId: result.client.id,
          email: result.client.dashboardEmail,
          name: result.client.name
        };
        sessionStorage.setItem('clientAuth', JSON.stringify(clientData));
        sessionStorage.setItem('clientSession', JSON.stringify(clientData));
        
        toast({
          title: "Acceso exitoso",
          description: `Bienvenido ${result.client.name}`
        });
        
        // Redirect to client dashboard
        setLocation(`/client/${result.client.id}/dashboard`);
      } else {
        throw new Error(result.message || "Credenciales inválidas");
      }
    } catch (error) {
      console.error("Login error:", error);
      toast({
        title: "Error de acceso",
        description: error instanceof Error ? error.message : "Credenciales incorrectas",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto h-12 w-12 bg-blue-100 rounded-full flex items-center justify-center mb-4">
            <Key className="h-6 w-6 text-blue-600" />
          </div>
          <CardTitle className="text-2xl font-bold text-gray-900">
            Acceso al Dashboard
          </CardTitle>
          <p className="text-sm text-gray-600 mt-2">
            Credenciales que el cliente usará para acceder a su dashboard
          </p>
        </CardHeader>
        
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleLogin)} className="space-y-6">
              
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email de Acceso</FormLabel>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                      <FormControl>
                        <Input 
                          placeholder="hello@replyhub.io"
                          className="pl-10 focus:ring-blue-500 focus:border-blue-500"
                          {...field} 
                        />
                      </FormControl>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Este email será usado para el login del cliente al dashboard
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contraseña</FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input 
                          type={showPassword ? "text" : "password"}
                          placeholder="••••••••"
                          className="pr-10 focus:ring-blue-500 focus:border-blue-500"
                          {...field} 
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-0 top-0 h-full px-3"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Se mostrará automáticamente la misma contraseña
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <Alert className="bg-blue-50 border-blue-200">
                <AlertDescription className="text-blue-800 text-sm">
                  <strong>Información sobre el acceso:</strong> El cliente usará estas credenciales para acceder a su dashboard personalizado. 
                  Asegúrate de compartir esta información de forma segura.
                </AlertDescription>
              </Alert>
              
              <Button 
                type="submit" 
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                disabled={isLoading}
              >
                {isLoading ? (
                  <div className="flex items-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Verificando...
                  </div>
                ) : (
                  "Acceder al Dashboard"
                )}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}