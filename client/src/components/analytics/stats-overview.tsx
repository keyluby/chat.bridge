import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, TrendingDown, Users, Bot, Grid3X3 as WidgetsIcon, DollarSign } from "lucide-react";

interface StatsOverviewProps {
  stats: {
    totalClients: number;
    activeAssistants: number; 
    totalWidgets: number;
    monthlyRevenue: number;
    clientsGrowth: number;
    assistantsGrowth: number;
    widgetsGrowth: number;
    revenueGrowth: number;
  };
}

export default function StatsOverview({ stats }: StatsOverviewProps) {
  const cards = [
    {
      title: "Clientes Totales",
      value: stats.totalClients,
      growth: stats.clientsGrowth,
      icon: Users,
      color: "text-blue-600",
      bgColor: "bg-blue-50"
    },
    {
      title: "Asistentes Activos", 
      value: stats.activeAssistants,
      growth: stats.assistantsGrowth,
      icon: Bot,
      color: "text-green-600",
      bgColor: "bg-green-50"
    },
    {
      title: "Widgets Desplegados",
      value: stats.totalWidgets,
      growth: stats.widgetsGrowth, 
      icon: WidgetsIcon,
      color: "text-purple-600",
      bgColor: "bg-purple-50"
    },
    {
      title: "Ingresos Mensuales",
      value: `$${stats.monthlyRevenue.toLocaleString()}`,
      growth: stats.revenueGrowth,
      icon: DollarSign,
      color: "text-emerald-600",
      bgColor: "bg-emerald-50"
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {cards.map((card, index) => (
        <Card key={index} className="relative overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              {card.title}
            </CardTitle>
            <div className={`p-2 rounded-lg ${card.bgColor}`}>
              <card.icon className={`h-5 w-5 ${card.color}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-1">
              <div className="text-2xl font-bold text-gray-900">
                {card.value}
              </div>
              <div className="flex items-center text-xs">
                {card.growth >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-green-500 mr-1" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-red-500 mr-1" />
                )}
                <span className={card.growth >= 0 ? "text-green-600" : "text-red-600"}>
                  {card.growth >= 0 ? "+" : ""}{card.growth}%
                </span>
                <span className="text-gray-500 ml-1">desde el mes anterior</span>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}