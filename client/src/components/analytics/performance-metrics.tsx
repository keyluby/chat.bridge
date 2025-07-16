import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Activity, Clock, CheckCircle, AlertTriangle } from "lucide-react";

interface PerformanceMetricsProps {
  metrics: {
    systemUptime: number;
    averageResponseTime: number;
    successfulDeployments: number;
    totalDeployments: number;
    clientSatisfaction: number;
    activeIssues: number;
  };
}

export default function PerformanceMetrics({ metrics }: PerformanceMetricsProps) {
  const deploymentSuccess = (metrics.successfulDeployments / metrics.totalDeployments) * 100;
  
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* System Health */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-green-600" />
            Estado del Sistema
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Tiempo de Actividad</span>
              <Badge variant={metrics.systemUptime >= 99 ? "default" : "destructive"}>
                {metrics.systemUptime}%
              </Badge>
            </div>
            <Progress value={metrics.systemUptime} className="h-2" />
          </div>
          
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Tiempo de Respuesta</span>
              <span className="text-sm font-medium">{metrics.averageResponseTime}ms</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-500" />
              <span className="text-xs text-gray-500">Promedio últimas 24h</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Problemas Activos</span>
              <Badge variant={metrics.activeIssues === 0 ? "default" : "destructive"}>
                {metrics.activeIssues}
              </Badge>
            </div>
            {metrics.activeIssues === 0 ? (
              <div className="flex items-center gap-2 text-green-600">
                <CheckCircle className="h-4 w-4" />
                <span className="text-xs">Todos los sistemas operativos</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="h-4 w-4" />
                <span className="text-xs">Requiere atención</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Deployment & Satisfaction */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-blue-600" />
            Rendimiento Operativo
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Despliegues Exitosos</span>
              <Badge variant={deploymentSuccess >= 95 ? "default" : "secondary"}>
                {deploymentSuccess.toFixed(1)}%
              </Badge>
            </div>
            <Progress value={deploymentSuccess} className="h-2" />
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">
                {metrics.successfulDeployments} de {metrics.totalDeployments} este mes
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Satisfacción del Cliente</span>
              <span className="text-sm font-medium">{metrics.clientSatisfaction}/5</span>
            </div>
            <Progress value={(metrics.clientSatisfaction / 5) * 100} className="h-2" />
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">Basado en feedback reciente</span>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {metrics.systemUptime >= 99 && deploymentSuccess >= 95 ? "Excelente" : "Bueno"}
              </div>
              <div className="text-xs text-gray-500">Estado General</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}