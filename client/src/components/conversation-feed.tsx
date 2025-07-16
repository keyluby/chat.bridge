import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plug, Paintbrush, BarChart3, Code } from "lucide-react";
import { Link } from "wouter";
import type { Conversation, Message } from "@shared/schema";

interface ConversationWithLastMessage extends Conversation {
  lastMessage?: Message;
  clientName?: string;
}

interface ConversationFeedProps {
  conversations: ConversationWithLastMessage[];
}

export default function ConversationFeed({ conversations }: ConversationFeedProps) {
  const getStatusColor = (conversation: ConversationWithLastMessage) => {
    if (conversation.isHumanTaken) {
      return "bg-red-100 text-red-800";
    }
    return "bg-green-100 text-green-800";
  };

  const getStatusText = (conversation: ConversationWithLastMessage) => {
    return conversation.isHumanTaken ? "Human" : "AI";
  };

  const quickActions = [
    {
      icon: Plug,
      label: "Connect N8N Webhook",
      href: "/webhooks",
      bgColor: "bg-blue-50 hover:bg-blue-100",
      iconColor: "text-chatbridge-primary"
    },
    {
      icon: Paintbrush,
      label: "Widget Builder",
      href: "/widget-builder",
      bgColor: "bg-green-50 hover:bg-green-100",
      iconColor: "text-chatbridge-accent"
    },
    {
      icon: BarChart3,
      label: "View Analytics",
      href: "/analytics",
      bgColor: "bg-orange-50 hover:bg-orange-100",
      iconColor: "text-chatbridge-status"
    },
    {
      icon: Code,
      label: "Generate Embed Code",
      href: "/embed",
      bgColor: "bg-purple-50 hover:bg-purple-100",
      iconColor: "text-purple-600"
    }
  ];

  return (
    <div className="space-y-6">
      {/* Active Conversations */}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-semibold text-gray-900">Active Conversations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {conversations.length > 0 ? (
              conversations.map((conversation) => (
                <div key={conversation.id} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
                  <div className="flex-shrink-0">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                      conversation.isHumanTaken ? "bg-chatbridge-danger" : "bg-chatbridge-primary"
                    }`}>
                      <span className="text-white text-sm">👤</span>
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {conversation.clientName || "Unknown Client"}
                    </p>
                    <p className="text-sm text-gray-500 truncate">
                      {conversation.lastMessage?.content || "No messages yet..."}
                    </p>
                  </div>
                  <div className="flex-shrink-0">
                    <Badge className={getStatusColor(conversation)}>
                      {getStatusText(conversation)}
                    </Badge>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-gray-500">
                No active conversations
              </div>
            )}
          </div>
          {conversations.length > 0 && (
            <div className="mt-4">
              <Button variant="ghost" className="w-full text-chatbridge-primary hover:text-blue-700">
                View All Conversations
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-semibold text-gray-900">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {quickActions.map((action, index) => (
              <Link key={index} href={action.href}>
                <Button 
                  variant="ghost" 
                  className={`w-full justify-start px-4 py-3 ${action.bgColor} transition-colors`}
                >
                  <action.icon className={`${action.iconColor} mr-3`} size={20} />
                  <span className="text-sm font-medium text-gray-900">{action.label}</span>
                </Button>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
