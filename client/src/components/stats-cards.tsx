import { Building, Bot, MessageCircle, Headphones } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface StatsCardsProps {
  stats: {
    activeClients: number;
    assistants: number;
    conversationsToday: number;
    humanInterventions: number;
  };
}

export default function StatsCards({ stats }: StatsCardsProps) {
  const cardData = [
    {
      title: "Active Clients",
      value: stats.activeClients,
      icon: Building,
      iconColor: "text-chatbridge-primary",
      bgColor: "text-chatbridge-primary"
    },
    {
      title: "AI Assistants",
      value: stats.assistants,
      icon: Bot,
      iconColor: "text-chatbridge-accent",
      bgColor: "text-chatbridge-accent"
    },
    {
      title: "Conversations Today",
      value: stats.conversationsToday.toLocaleString(),
      icon: MessageCircle,
      iconColor: "text-chatbridge-status",
      bgColor: "text-chatbridge-status"
    },
    {
      title: "Human Interventions",
      value: stats.humanInterventions,
      icon: Headphones,
      iconColor: "text-chatbridge-danger",
      bgColor: "text-chatbridge-danger"
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      {cardData.map((card, index) => (
        <Card key={index} className="shadow-sm border border-gray-200">
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <card.icon className={`${card.iconColor} text-2xl`} size={32} />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">{card.title}</p>
                <p className="text-2xl font-bold text-gray-900">{card.value}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
