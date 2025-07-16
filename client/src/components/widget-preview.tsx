import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageCircle, Send } from "lucide-react";
import type { WidgetConfig } from "@shared/schema";

interface WidgetPreviewProps {
  config: WidgetConfig;
  onGenerateCode: () => void;
  onSaveTemplate: () => void;
}

export default function WidgetPreview({ config, onGenerateCode, onSaveTemplate }: WidgetPreviewProps) {
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);
  const [previewMessages, setPreviewMessages] = useState([
    { id: 1, content: config.welcomeMessage, sender: "bot" }
  ]);

  const themeColors = {
    blue: "#1976D2",
    green: "#00C853", 
    orange: "#FF5722",
    purple: "#9C27B0"
  };

  const primaryColor = config.primaryColor || themeColors[config.theme];
  
  const sizeConfig = {
    small: { width: "280px", height: "350px" },
    medium: { width: "320px", height: "400px" },
    large: { width: "400px", height: "500px" }
  };

  const widgetSize = sizeConfig[config.size];

  const positionStyles = config.position === "bottom-right" 
    ? { bottom: "24px", right: "24px" }
    : { bottom: "24px", left: "24px" };

  return (
    <div className="bg-gray-100 rounded-lg p-6 relative">
      <div className="text-center mb-4">
        <h4 className="text-lg font-medium text-gray-900">Live Preview</h4>
      </div>
      
      {/* Mock website background */}
      <div className="bg-white rounded-lg shadow-sm p-4 h-96 relative overflow-hidden">
        <div className="space-y-3">
          <div className="h-4 bg-gray-200 rounded w-3/4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
          <div className="h-4 bg-gray-200 rounded w-2/3"></div>
        </div>
        
        {/* Widget preview */}
        <div className="absolute" style={positionStyles}>
          {/* Chat button */}
          <div 
            className="w-14 h-14 rounded-full flex items-center justify-center cursor-pointer shadow-lg"
            style={{ backgroundColor: primaryColor }}
            onClick={() => setIsWidgetOpen(!isWidgetOpen)}
          >
            <MessageCircle className="text-white" size={24} />
          </div>
          
          {/* Chat window preview */}
          {isWidgetOpen && (
            <div 
              className="absolute bottom-16 bg-white rounded-lg shadow-xl border border-gray-200 overflow-hidden"
              style={{ 
                width: widgetSize.width, 
                height: widgetSize.height,
                ...(config.position === "bottom-left" ? { left: 0 } : { right: 0 })
              }}
            >
              {/* Header */}
              <div className="p-4 text-white" style={{ backgroundColor: primaryColor }}>
                <h3 className="font-semibold">Customer Support</h3>
                <p className="text-sm opacity-90">We're here to help</p>
              </div>
              
              {/* Messages */}
              <div className="flex-1 bg-gray-50 p-4 overflow-y-auto" style={{ height: "calc(100% - 120px)" }}>
                {previewMessages.map((message) => (
                  <div 
                    key={message.id}
                    className={`p-3 rounded-lg shadow-sm mb-3 max-w-xs ${
                      message.sender === "bot" 
                        ? "bg-white" 
                        : "bg-blue-500 text-white ml-auto"
                    }`}
                  >
                    <p className="text-sm">{message.content}</p>
                  </div>
                ))}
              </div>
              
              {/* Input */}
              <div className="p-4 border-t bg-white">
                <div className="flex items-center space-x-2">
                  <input 
                    type="text" 
                    placeholder="Type your message..." 
                    className="flex-1 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2"
                    style={{ focusRingColor: primaryColor }}
                  />
                  <button 
                    className="text-white p-2 rounded-lg"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      
      <div className="mt-4 text-center space-x-3">
        <Button 
          onClick={onGenerateCode}
          className="bg-chatbridge-primary text-white hover:bg-blue-700"
        >
          Generate Code
        </Button>
        <Button 
          variant="secondary"
          onClick={onSaveTemplate}
          className="bg-gray-200 text-gray-700 hover:bg-gray-300"
        >
          Save Template
        </Button>
      </div>
    </div>
  );
}
