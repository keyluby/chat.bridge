import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { 
  BarChart3, 
  MessageCircle, 
  Bot, 
  Settings, 
  LogOut, 
  ChevronLeft, 
  ChevronRight,
  Home,
  Monitor
} from "lucide-react";

interface ClientSidebarProps {
  agency?: {
    name: string;
    logo?: string | null;
    primaryColor?: string | null;
    secondaryColor?: string | null;
    textColor?: string | null;
  };
  client?: {
    name: string;
  };
}

export default function ClientSidebar({ agency, client }: ClientSidebarProps) {
  const [location] = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const primaryColor = agency?.primaryColor || "#2563eb";
  const textColor = agency?.textColor || "#1e293b";

  const menuItems = [
    {
      icon: Home,
      label: "Dashboard",
      path: "/client-dashboard",
      active: location === "/client-dashboard"
    },
    {
      icon: MessageCircle,
      label: "Conversaciones",
      path: "/client-conversations", 
      active: location === "/client-conversations"
    },
    {
      icon: Bot,
      label: "Mis Asistentes",
      path: "/client-assistants",
      active: location === "/client-assistants"
    },
    {
      icon: Settings,
      label: "Configuración",
      path: "/client-settings",
      active: location === "/client-settings"
    }
  ];

  return (
    <>
      <div 
        className={`h-full bg-white border-r border-gray-200 transition-all duration-300 ${
          collapsed ? 'w-16' : 'w-64'
        } relative flex flex-col`}
      >
        {/* Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-gray-100">
          {!collapsed && (
            <div className="flex items-center">
              {agency?.logo ? (
                <img 
                  src={agency.logo} 
                  alt={agency.name} 
                  className="h-8 w-8 object-contain rounded"
                />
              ) : (
                <div 
                  className="h-8 w-8 rounded flex items-center justify-center text-white font-bold text-sm"
                  style={{ backgroundColor: primaryColor }}
                >
                  {agency?.name?.charAt(0) || 'A'}
                </div>
              )}
              <div className="ml-3">
                <h1 className="font-bold text-sm" style={{ color: textColor }}>
                  {agency?.name || 'Mi Agencia'}
                </h1>
                <p className="text-xs text-gray-500">
                  {client?.name || 'Panel de Cliente'}
                </p>
              </div>
            </div>
          )}

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4 text-gray-400" />
            ) : (
              <ChevronLeft className="h-4 w-4 text-gray-400" />
            )}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link 
                key={item.path}
                href={item.path}
                className={`flex items-center px-3 py-2.5 rounded-lg transition-all duration-200 group ${
                  item.active 
                    ? 'text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
                style={item.active ? { backgroundColor: primaryColor } : {}}
              >
                <Icon className={`h-5 w-5 ${collapsed ? 'mx-auto' : 'mr-3'}`} />
                {!collapsed && (
                  <span className="font-medium text-sm">
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100">
          <Link
            href="/client-login"
            className="flex items-center px-3 py-2.5 rounded-lg text-gray-600 hover:bg-red-50 hover:text-red-600 transition-colors group"
          >
            <LogOut className={`h-5 w-5 ${collapsed ? 'mx-auto' : 'mr-3'}`} />
            {!collapsed && (
              <span className="font-medium text-sm">
                Cerrar Sesión
              </span>
            )}
          </Link>
        </div>
      </div>
    </>
  );
}