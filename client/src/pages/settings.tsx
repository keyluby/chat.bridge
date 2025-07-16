import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import Sidebar from "@/components/layout/sidebar";
import { 
  Settings as SettingsIcon, 
  User, 
  Bell, 
  Shield, 
  CreditCard, 
  Building2,
  Mail,
  Phone,
  Globe,
  Upload,
  Image
} from "lucide-react";

export default function SettingsPage() {
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setLogoFile(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setLogoPreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };
  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />
      
      <div className="flex-1 overflow-auto">
        <div className="max-w-4xl mx-auto px-6 py-8">
          {/* Page Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Configuraciones</h1>
            <p className="mt-2 text-gray-600">
              Administra la configuración de tu agencia y preferencias
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Settings Navigation */}
            <div className="lg:col-span-1">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Configuración</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Button variant="default" className="w-full justify-start">
                    <User className="h-4 w-4 mr-2" />
                    Perfil de Agencia
                  </Button>
                  <Button variant="ghost" className="w-full justify-start">
                    <Bell className="h-4 w-4 mr-2" />
                    Notificaciones
                  </Button>
                  <Button variant="ghost" className="w-full justify-start">
                    <Shield className="h-4 w-4 mr-2" />
                    Seguridad
                  </Button>
                  <Button variant="ghost" className="w-full justify-start">
                    <CreditCard className="h-4 w-4 mr-2" />
                    Facturación
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Main Settings Content */}
            <div className="lg:col-span-2 space-y-6">
              {/* Agency Profile */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-5 w-5" />
                    Perfil de Agencia
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="agency-name">Nombre de la Agencia</Label>
                      <Input 
                        id="agency-name" 
                        defaultValue="Digital Agency Pro"
                        placeholder="Nombre de tu agencia"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="agency-domain">Dominio Principal</Label>
                      <Input 
                        id="agency-domain" 
                        defaultValue="digitalagency.com"
                        placeholder="tu-agencia.com"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="agency-description">Descripción</Label>
                    <Input 
                      id="agency-description" 
                      defaultValue="Agencia digital especializada en soluciones de IA"
                      placeholder="Describe tu agencia"
                    />
                  </div>

                  <div className="space-y-4">
                    <Label className="flex items-center gap-2">
                      <Image className="h-4 w-4" />
                      Logo de la Agencia
                    </Label>
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-20 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center bg-gray-50">
                        {logoPreview ? (
                          <img 
                            src={logoPreview} 
                            alt="Logo preview" 
                            className="w-full h-full object-cover rounded-lg"
                          />
                        ) : (
                          <Building2 className="h-8 w-8 text-gray-400" />
                        )}
                      </div>
                      <div className="flex-1">
                        <Input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                          id="logo-upload"
                        />
                        <Label
                          htmlFor="logo-upload"
                          className="flex items-center gap-2 cursor-pointer"
                        >
                          <Button type="button" variant="outline" className="flex items-center gap-2">
                            <Upload className="h-4 w-4" />
                            Subir Logo
                          </Button>
                        </Label>
                        <p className="text-xs text-gray-500 mt-1">
                          Formatos recomendados: PNG, JPG. Tamaño máximo: 2MB
                        </p>
                      </div>
                    </div>
                  </div>

                  <Separator />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="contact-email" className="flex items-center gap-2">
                        <Mail className="h-4 w-4" />
                        Email de Contacto
                      </Label>
                      <Input 
                        id="contact-email" 
                        type="email"
                        defaultValue="admin@digitalagency.com"
                        placeholder="contacto@tu-agencia.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="contact-phone" className="flex items-center gap-2">
                        <Phone className="h-4 w-4" />
                        Teléfono
                      </Label>
                      <Input 
                        id="contact-phone" 
                        defaultValue="+1 (555) 123-4567"
                        placeholder="+1 (555) 000-0000"
                      />
                    </div>
                  </div>

                  <div className="pt-4">
                    <Button>Guardar Cambios</Button>
                  </div>
                </CardContent>
              </Card>

              {/* Notification Settings */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bell className="h-5 w-5" />
                    Configuración de Notificaciones
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label htmlFor="notifications-email">Notificaciones por Email</Label>
                      <p className="text-sm text-gray-600">
                        Recibe alertas importantes por correo electrónico
                      </p>
                    </div>
                    <Switch id="notifications-email" defaultChecked />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label htmlFor="notifications-human-takeover">Intervención Humana</Label>
                      <p className="text-sm text-gray-600">
                        Notificar cuando se requiera intervención humana
                      </p>
                    </div>
                    <Switch id="notifications-human-takeover" defaultChecked />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label htmlFor="notifications-new-client">Nuevos Clientes</Label>
                      <p className="text-sm text-gray-600">
                        Alertas cuando se agreguen nuevos clientes
                      </p>
                    </div>
                    <Switch id="notifications-new-client" defaultChecked />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label htmlFor="notifications-system">Alertas del Sistema</Label>
                      <p className="text-sm text-gray-600">
                        Notificaciones sobre el estado del sistema
                      </p>
                    </div>
                    <Switch id="notifications-system" />
                  </div>
                </CardContent>
              </Card>

              {/* API Settings */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="h-5 w-5" />
                    Configuración de API
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="api-key">Clave API de la Agencia</Label>
                    <div className="flex gap-2">
                      <Input 
                        id="api-key" 
                        type="password"
                        defaultValue="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        readOnly
                      />
                      <Button variant="outline">Regenerar</Button>
                    </div>
                    <p className="text-sm text-gray-600">
                      Usa esta clave para integrar con sistemas externos
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="webhook-url">URL de Webhook Global</Label>
                    <Input 
                      id="webhook-url" 
                      defaultValue="https://digitalagency.com/webhooks/chatbridge"
                      placeholder="https://tu-sistema.com/webhook"
                    />
                    <p className="text-sm text-gray-600">
                      Endpoint para recibir eventos de todos los asistentes
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Plan & Billing */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5" />
                    Plan y Facturación
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between p-4 bg-blue-50 rounded-lg">
                    <div>
                      <h3 className="font-medium text-gray-900">Plan Profesional</h3>
                      <p className="text-sm text-gray-600">Hasta 25 clientes y asistentes ilimitados</p>
                    </div>
                    <Badge className="bg-blue-600">Activo</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-gray-600">Clientes utilizados:</span>
                      <span className="ml-1 font-medium">6 / 25</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Próxima facturación:</span>
                      <span className="ml-1 font-medium">Feb 15, 2025</span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button variant="outline">Cambiar Plan</Button>
                    <Button variant="outline">Ver Facturas</Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}