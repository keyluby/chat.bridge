import { useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/layout/sidebar";
import StatsOverview from "@/components/analytics/stats-overview";
import PerformanceMetrics from "@/components/analytics/performance-metrics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, Users, Clock, CheckCircle } from "lucide-react";

const AGENCY_ID = 1; // Mock agency ID

export default function AgencyDashboard() {
  // Fetch agency stats
  const { data: stats } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'stats'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/stats`);
      if (!response.ok) throw new Error('Failed to fetch stats');
      return response.json();
    }
  });

  // Fetch clients with assistants
  const { data: clients = [], isLoading: clientsLoading } = useQuery({
    queryKey: ['/api/agencies', AGENCY_ID, 'clients'],
    queryFn: async () => {
      const response = await fetch(`/api/agencies/${AGENCY_ID}/clients`);
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    }
  });

  // Calculate analytics for professional dashboard
  const dashboardStats = {
    totalClients: clients.length,
    activeAssistants: clients.reduce((acc, c) => acc + c.assistants.length, 0),
    totalWidgets: clients.reduce((acc, c) => acc + c.assistants.length, 0), // Simplified - each assistant has potential widget
    monthlyRevenue: clients.length * 299, // $299 per client monthly
    clientsGrowth: 12.5,
    assistantsGrowth: 8.2,
    widgetsGrowth: 15.3,
    revenueGrowth: 18.7
  };

  const performanceMetrics = {
    systemUptime: 99.8,
    averageResponseTime: 245,
    successfulDeployments: 47,
    totalDeployments: 50,
    clientSatisfaction: 4.7,
    activeIssues: 0
  };

  if (clientsLoading) {
    return (
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-2 text-gray-600">Cargando dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />
      
      <div className="flex-1 overflow-auto">
        <div className="max-w-7xl mx-auto px-6 py-8">
          {/* Dashboard Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="mt-2 text-gray-600">
              Resumen ejecutivo de tu agencia y rendimiento de asistentes IA
            </p>
          </div>

          {/* Key Performance Stats */}
          <div className="mb-8">
            <StatsOverview stats={dashboardStats} />
          </div>

          {/* Performance Metrics */}
          <div className="mb-8">
            <PerformanceMetrics metrics={performanceMetrics} />
          </div>

          {/* Recent Activity & Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Growth Trends */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-green-600" />
                  Tendencias de Crecimiento
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <Users className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">Nuevos Clientes</p>
                      <p className="text-xs text-gray-600">Este mes</p>
                    </div>
                  </div>
                  <Badge className="bg-blue-600">+3</Badge>
                </div>

                <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">Despliegues Exitosos</p>
                      <p className="text-xs text-gray-600">Últimos 30 días</p>
                    </div>
                  </div>
                  <Badge className="bg-green-600">94%</Badge>
                </div>

                <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <Clock className="h-5 w-5 text-purple-600" />
                    <div>
                      <p className="text-sm font-medium text-gray-900">Tiempo Promedio Setup</p>
                      <p className="text-xs text-gray-600">Por cliente nuevo</p>
                    </div>
                  </div>
                  <Badge className="bg-purple-600">2.3h</Badge>
                </div>
              </CardContent>
            </Card>

            {/* Top Performing Clients */}
            <Card>
              <CardHeader>
                <CardTitle>Clientes Destacados</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {clients.slice(0, 4).map((client, index) => (
                    <div key={client.id} className="flex items-center justify-between p-3 border border-gray-100 rounded-lg">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                          <span className="text-sm font-medium text-blue-600">
                            {client.name.charAt(0)}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{client.name}</p>
                          <p className="text-xs text-gray-600">{client.assistants.length} asistentes</p>
                        </div>
                      </div>
                      <Badge variant={client.status === 'active' ? 'default' : 'secondary'}>
                        {client.status === 'active' ? 'Activo' : 'Pendiente'}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}