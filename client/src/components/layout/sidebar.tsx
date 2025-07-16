import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  Users, 
  Bot, 
  Grid3X3, 
  Settings,
  ChevronDown,
  Building2
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useState } from "react";

interface SidebarProps {
  className?: string;
}

export default function Sidebar({ className }: SidebarProps) {
  const [location] = useLocation();
  const [isOpen, setIsOpen] = useState(true);

  const menuItems = [
    {
      title: "Dashboard",
      href: "/",
      icon: LayoutDashboard,
      active: location === "/"
    },
    {
      title: "Clientes",
      href: "/clients",
      icon: Users,
      active: location.startsWith("/client")
    },
    {
      title: "Asistentes IA",
      href: "/assistants",
      icon: Bot,
      active: location.startsWith("/assistant")
    },
    {
      title: "Widgets",
      href: "/widgets",
      icon: Grid3X3,
      active: location.startsWith("/widget")
    },
    {
      title: "Configuraciones",
      href: "/settings",
      icon: Settings,
      active: location.startsWith("/settings")
    }
  ];

  return (
    <div className={cn(
      "flex h-screen w-64 flex-col bg-white border-r border-gray-200",
      className
    )}>
      {/* Header */}
      <div className="flex items-center gap-2 px-6 py-5 border-b border-gray-200">
        <div className="flex items-center justify-center w-8 h-8 bg-blue-600 rounded-lg">
          <Building2 className="h-5 w-5 text-white" />
        </div>
        <div className="flex flex-col">
          <h1 className="text-lg font-semibold text-gray-900">ChatBridge</h1>
          <p className="text-xs text-gray-500">Digital Agency Pro</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-6 space-y-2">
        {menuItems.map((item) => (
          <Link key={item.href} href={item.href}>
            <Button
              variant={item.active ? "default" : "ghost"}
              className={cn(
                "w-full justify-start gap-3 h-11 px-3",
                item.active 
                  ? "bg-blue-600 text-white hover:bg-blue-700" 
                  : "text-gray-700 hover:bg-gray-100"
              )}
            >
              <item.icon className="h-5 w-5" />
              {item.title}
            </Button>
          </Link>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-4 py-4 border-t border-gray-200">
        <div className="flex items-center gap-3 px-3 py-2">
          <div className="flex items-center justify-center w-8 h-8 bg-gray-200 rounded-full">
            <span className="text-sm font-medium text-gray-600">DA</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">
              Digital Agency
            </p>
            <p className="text-xs text-gray-500 truncate">
              admin@agency.com
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}