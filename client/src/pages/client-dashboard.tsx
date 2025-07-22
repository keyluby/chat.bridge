import { useQuery } from "@tanstack/react-query";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { useEffect } from "react";
import { useLocation, useParams } from "wouter";
import { BarChart3, MessageCircle, Users, TrendingUp, Clock, Bot } from "lucide-react";
import { useState } from "react";
import ClientSidebar from "@/components/ClientSidebar";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import type { Agency, Client, Assistant } from "@shared/schema";

export default function ClientDashboard() {
  const [clientSession] = useSessionStorage("clientSession", null);
  const [, setLocation] = useLocation();
  const params = useParams();

  // Get client ID from URL params (for agency view) or session (for client direct login)
  const clientId = params?.id ? parseInt(params.id as string) : (clientSession as any)?.clientId;
  const isAgencyView = !!params?.id; // If accessing via /client/:id/dashboard, it's agency view

  // Only redirect to login if it's not an agency view and no client session
  useEffect(() => {
    if (!isAgencyView && !clientSession) {
      setLocation("/client-login");
    }
  }, [clientSession, setLocation, isAgencyView]);

  // Fetch client data
  const { data: client, isLoading: clientLoading } = useQuery<Client>({
    queryKey: ['/api/clients', clientId],
    enabled: !!clientId
  });

  // Fetch agency data for branding
  const { data: agency, isLoading: agencyLoading } = useQuery<Agency>({
    queryKey: ['/api/agencies', client?.agencyId],
    enabled: !!client?.agencyId
  });

  // Fetch client stats
  const { data: stats, isLoading: statsLoading } = useQuery<{
    totalConversations: number;
    aiResolved: number;
    humanIntervention: number;
    avgResponseTime: string;
  }>({
    queryKey: ['/api/clients', clientId, 'stats'],
    enabled: !!clientId
  });

  // Fetch client assistants
  const { data: assistants, isLoading: assistantsLoading } = useQuery<Assistant[]>({
    queryKey: ['/api/clients', clientId, 'assistants'],
    enabled: !!clientId
  });

  

  

  // Only check client session if not in agency view
  if (!isAgencyView && !clientSession) {
    return null; // Will redirect
  }

  if (clientLoading || statsLoading || assistantsLoading || agencyLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando dashboard...</p>
        </div>
      </div>
    );
  }

  const primaryColor = agency?.primaryColor || "#2563eb";
  const accentColor = agency?.accentColor || "#059669";
  const backgroundColor = agency?.backgroundColor || "#f8fafc";
  const textColor = agency?.textColor || "#1e293b";

  const statsCards = [
    {
      title: "Conversaciones Totales",
      value: stats?.totalConversations || 0,
      icon: MessageCircle,
      color: primaryColor,
      bgColor: `${primaryColor}1a`
    },
    {
      title: "IA Resuelta",
      value: stats?.aiResolved || 0,
      icon: Bot,
      color: accentColor,
      bgColor: `${accentColor}1a`
    },
    {
      title: "Intervención Humana",
      value: stats?.humanIntervention || 0,
      icon: Users,
      color: "#f59e0b",
      bgColor: "#f59e0b1a"
    },
    {
      title: "Tiempo Promedio",
      value: "2.3 min",
      icon: Clock,
      color: "#8b5cf6",
      bgColor: "#8b5cf61a"
    }
  ];

  return (
    <div className="flex h-screen" style={{ backgroundColor }}>
      <ClientSidebar agency={agency} client={client} />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-white shadow-sm border-b border-gray-200">
          <div className="px-6 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold" style={{ color: textColor }}>
                  Analítica
                </h1>
                <p className="text-gray-600">
                  Panel de control y métricas de tus asistentes IA
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select 
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  defaultValue="90"
                >
                  <option value="7">Últimos 7 días</option>
                  <option value="30">Últimos 30 días</option>
                  <option value="90">Últimos 90 días</option>
                </select>
                <p className="text-xs text-gray-500">
                  Actualizado 21 jul. 11:00
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          <div className="max-w-7xl mx-auto space-y-6">
            <div className="mb-8">
              <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
              <p className="text-muted-foreground">
                Vista general del rendimiento de tus asistentes IA
              </p>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {statsCards.map((stat, index) => {
                const Icon = stat.icon;
                return (
                  <div 
                    key={index}
                    className="bg-white p-6 rounded-xl border border-gray-100 hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-gray-600 mb-1">
                          {stat.title}
                        </p>
                        <p className="text-2xl font-bold" style={{ color: stat.color }}>
                          {stat.value}
                        </p>
                      </div>
                      <div 
                        className="p-3 rounded-lg"
                        style={{ backgroundColor: stat.bgColor }}
                      >
                        <Icon className="h-6 w-6" style={{ color: stat.color }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

              {/* Messages Chart */}
              <div className="bg-white p-6 rounded-xl border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold" style={{ color: textColor }}>
                    Mensajes entrantes
                  </h3>
                  <span className="text-sm text-gray-500">N/A</span>
                </div>
                <p className="text-sm text-gray-600 mb-6">
                  La cantidad de mensajes de texto enviados por los usuarios a tu asistente
                </p>

                {/* Mock Chart Area */}
                <div className="h-48 border-2 border-dashed border-gray-200 rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <BarChart3 className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">
                      Gráfico de mensajes entrantes
                    </p>
                    <p className="text-xs text-gray-400">
                      Datos próximamente disponibles
                    </p>
                  </div>
                </div>

                <div className="flex justify-between items-center mt-4 text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: primaryColor }}></div>
                    <span>El último</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-orange-400"></div>
                    <span>Anterior</span>
                  </div>
                </div>
              </div>

              {/* Conversations Chart */}
              <div className="bg-white p-6 rounded-xl border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold" style={{ color: textColor }}>
                    Conversaciones
                  </h3>
                  <span className="text-sm text-gray-500">N/A</span>
                </div>
                <p className="text-sm text-gray-600 mb-6">
                  La cantidad de conversaciones/usuarios que ha tenido tu asistente
                </p>

                {/* Mock Chart Area */}
                <div className="h-48 border-2 border-dashed border-gray-200 rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <TrendingUp className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">
                      Gráfico de conversaciones
                    </p>
                    <p className="text-xs text-gray-400">
                      Datos próximamente disponibles
                    </p>
                  </div>
                </div>

                <div className="flex justify-between items-center mt-4 text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: accentColor }}></div>
                    <span>El último</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-orange-400"></div>
                    <span>Anterior</span>
                  </div>
                </div>
              </div>
            </div>

            

            {/* Assistants Performance */}
            {assistants && assistants.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-100 p-6">
                <h2 className="text-xl font-bold mb-6" style={{ color: textColor }}>
                  Rendimiento de Asistentes
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {assistants.map((assistant) => (
                    <div 
                      key={assistant.id} 
                      className="p-4 border border-gray-200 rounded-lg hover:shadow-sm transition-shadow"
                    >
                      <div className="flex items-center mb-3">
                        {assistant.logo ? (
                          <img 
                            src={assistant.logo} 
                            alt={assistant.name}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                        ) : (
                          <div 
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                            style={{ backgroundColor: primaryColor }}
                          >
                            {assistant.name.charAt(0)}
                          </div>
                        )}
                        <div className="ml-3">
                          <h3 className="font-semibold" style={{ color: textColor }}>
                            {assistant.name}
                          </h3>
                          <span className={`inline-block px-2 py-1 text-xs rounded-full ${
                            assistant.isActive 
                              ? 'bg-green-100 text-green-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {assistant.isActive ? 'Activo' : 'Inactivo'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">Conversaciones:</span>
                          <span className="font-medium">0</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Mensajes:</span>
                          <span className="font-medium">0</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Tasa de éxito:</span>
                          <span className="font-medium text-green-600">N/A</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}