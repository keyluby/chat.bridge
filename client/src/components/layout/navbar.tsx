import { MessageCircle, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";

interface NavbarProps {
  agencyName?: string;
  userInitials?: string;
}

export default function Navbar({ agencyName = "Digital Agency Pro", userInitials = "DA" }: NavbarProps) {
  const [location] = useLocation();

  const navItems = [
    { path: "/", label: "Dashboard", active: location === "/" },
    { path: "/widget-builder", label: "Widget Builder", active: location.includes("/widget-builder") },
    { path: "/clients", label: "Clients", active: location.includes("/client") },
    { path: "/analytics", label: "Analytics", active: location.includes("/analytics") },
  ];

  return (
    <nav className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
            <div className="flex-shrink-0 flex items-center">
              <MessageCircle className="text-chatbridge-primary text-2xl mr-3" />
              <span className="text-xl font-bold text-gray-900">ChatBridge</span>
            </div>
            <div className="hidden md:block ml-10">
              <div className="flex items-baseline space-x-4">
                {navItems.map((item) => (
                  <Link key={item.path} href={item.path}>
                    <Button 
                      variant={item.active ? "default" : "ghost"}
                      className={item.active ? "bg-chatbridge-primary text-white" : "text-gray-500 hover:text-gray-700"}
                    >
                      {item.label}
                    </Button>
                  </Link>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <Button variant="ghost" size="icon" className="text-gray-500 hover:text-gray-700">
              <Bell className="h-5 w-5" />
            </Button>
            <div className="flex items-center space-x-3">
              <span className="text-sm font-medium text-gray-700">{agencyName}</span>
              <div className="w-8 h-8 bg-chatbridge-primary rounded-full flex items-center justify-center">
                <span className="text-white text-sm font-medium">{userInitials}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
