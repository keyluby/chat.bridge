import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  MessageCircle, 
  X, 
  Send, 
  Minimize2, 
  Settings,
  Smile,
  Paperclip,
  Globe,
  Mic,
  MoreVertical
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  content: string;
  sender: 'user' | 'ai';
  timestamp: Date;
}

interface ChatWidgetProps {
  assistant: {
    id: number;
    name: string;
    logo?: string;
    n8nWebhookUrl: string;
  };
  config: {
    theme: 'blue' | 'green' | 'orange' | 'purple';
    position: 'bottom-right' | 'bottom-left';
    size: 'small' | 'medium' | 'large';
    welcomeMessage: string;
    isActive: boolean;
  };
  onClose?: () => void;
}

const themeColors = {
  blue: {
    primary: 'rgb(59, 130, 246)',
    secondary: 'rgb(219, 234, 254)',
    accent: 'rgb(30, 64, 175)',
    gradient: 'linear-gradient(135deg, rgb(59, 130, 246) 0%, rgb(30, 64, 175) 100%)'
  },
  green: {
    primary: 'rgb(16, 185, 129)',
    secondary: 'rgb(209, 250, 229)',
    accent: 'rgb(4, 120, 87)',
    gradient: 'linear-gradient(135deg, rgb(16, 185, 129) 0%, rgb(4, 120, 87) 100%)'
  },
  orange: {
    primary: 'rgb(245, 158, 11)',
    secondary: 'rgb(254, 243, 199)',
    accent: 'rgb(217, 119, 6)',
    gradient: 'linear-gradient(135deg, rgb(245, 158, 11) 0%, rgb(217, 119, 6) 100%)'
  },
  purple: {
    primary: 'rgb(139, 92, 246)',
    secondary: 'rgb(233, 213, 255)',
    accent: 'rgb(124, 58, 237)',
    gradient: 'linear-gradient(135deg, rgb(139, 92, 246) 0%, rgb(124, 58, 237) 100%)'
  }
};

const sizeConfig = {
  small: { width: '320px', height: '480px' },
  medium: { width: '380px', height: '580px' },
  large: { width: '420px', height: '640px' }
};

export default function ChatWidget({ assistant, config, onClose }: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [language, setLanguage] = useState('es');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const theme = themeColors[config.theme];
  const size = sizeConfig[config.size];

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      // Add welcome message
      setMessages([{
        id: '1',
        content: config.welcomeMessage,
        sender: 'ai',
        timestamp: new Date()
      }]);
    }
  }, [isOpen, config.welcomeMessage, messages.length]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const sendMessage = async (content: string) => {
    if (!content.trim()) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      content,
      sender: 'user',
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputMessage('');
    setIsTyping(true);

    try {
      // Send to N8N webhook
      const response = await fetch(assistant.n8nWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sessionId: `chat_${Date.now()}`,
          content,
          sender: 'user',
          assistantId: assistant.id,
          timestamp: new Date().toISOString()
        })
      });

      if (response.ok) {
        const data = await response.json();
        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          content: data.response || data.message || 'Gracias por tu mensaje.',
          sender: 'ai',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, aiMessage]);
      } else {
        throw new Error('Error al enviar mensaje');
      }
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: 'Lo siento, hubo un error al procesar tu mensaje. Por favor, intenta de nuevo.',
        sender: 'ai',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(inputMessage);
    }
  };

  const toggleChat = () => {
    setIsOpen(!isOpen);
    setIsMinimized(false);
  };

  const minimizeChat = () => {
    setIsMinimized(true);
  };

  const quickMessages = [
    '¿Cómo puedes ayudarme?',
    'Explícame algo',
    'Necesito ayuda con...'
  ];

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('es-ES', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const positionClass = config.position === 'bottom-right' 
    ? 'bottom-4 right-4' 
    : 'bottom-4 left-4';

  return (
    <div className={cn('fixed z-50', positionClass)} style={{ fontFamily: 'system-ui, sans-serif' }}>
      {/* Chat Window */}
      {isOpen && !isMinimized && (
        <div 
          className="bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden mb-4"
          style={{ width: size.width, height: size.height }}
        >
          {/* Header */}
          <div 
            className="px-4 py-3 text-white relative overflow-hidden"
            style={{ background: theme.gradient }}
          >
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center space-x-3">
                <div className="relative">
                  <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center">
                    {assistant.logo ? (
                      <img 
                        src={assistant.logo} 
                        alt={assistant.name}
                        className="w-6 h-6 rounded-full object-cover"
                      />
                    ) : (
                      <MessageCircle className="w-6 h-6 text-white" />
                    )}
                  </div>
                  {isOnline && (
                    <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-400 rounded-full border-2 border-white"></div>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-white">{assistant.name}</h3>
                  <p className="text-xs text-white/80">
                    {isOnline ? 'En línea' : 'Desconectado'}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={minimizeChat}
                  className="text-white hover:bg-white/20 h-8 w-8 p-0"
                >
                  <Minimize2 className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsOpen(false)}
                  className="text-white hover:bg-white/20 h-8 w-8 p-0"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50" style={{ height: 'calc(100% - 140px)' }}>
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  'flex',
                  message.sender === 'user' ? 'justify-end' : 'justify-start'
                )}
              >
                <div
                  className={cn(
                    'max-w-[80%] px-4 py-2 rounded-2xl relative',
                    message.sender === 'user'
                      ? 'text-white rounded-br-md'
                      : 'bg-white text-gray-800 rounded-bl-md shadow-sm border border-gray-100'
                  )}
                  style={message.sender === 'user' ? { 
                    background: theme.gradient 
                  } : {}}
                >
                  {message.sender === 'ai' && (
                    <div className="flex items-start space-x-2">
                      <div className="w-6 h-6 bg-gray-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                        {assistant.logo ? (
                          <img 
                            src={assistant.logo} 
                            alt={assistant.name}
                            className="w-4 h-4 rounded-full object-cover"
                          />
                        ) : (
                          <MessageCircle className="w-3 h-3 text-gray-500" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="text-sm leading-relaxed">{message.content}</p>
                        <p className="text-xs text-gray-500 mt-1">
                          {formatTime(message.timestamp)}
                        </p>
                      </div>
                    </div>
                  )}
                  {message.sender === 'user' && (
                    <div>
                      <p className="text-sm leading-relaxed">{message.content}</p>
                      <p className="text-xs text-white/70 mt-1">
                        {formatTime(message.timestamp)}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-white p-3 rounded-2xl rounded-bl-md shadow-sm border border-gray-100">
                  <div className="flex space-x-1">
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Messages */}
            {messages.length === 1 && (
              <div className="space-y-2">
                {quickMessages.map((msg, index) => (
                  <button
                    key={index}
                    onClick={() => sendMessage(msg)}
                    className="block w-full text-left px-4 py-2 bg-white rounded-full border border-gray-200 hover:border-gray-300 transition-colors text-sm text-gray-700"
                  >
                    {msg}
                  </button>
                ))}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="p-4 bg-white border-t border-gray-100">
            <div className="flex items-center space-x-2 bg-gray-50 rounded-full p-2">
              <Input
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Escribe tu mensaje aquí..."
                className="flex-1 border-none bg-transparent focus:ring-0 focus:outline-none"
              />
              <Button
                variant="ghost"
                size="sm"
                className="text-gray-400 hover:text-gray-600 h-8 w-8 p-0"
              >
                <Paperclip className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-gray-400 hover:text-gray-600 h-8 w-8 p-0"
              >
                <Smile className="w-4 h-4" />
              </Button>
              <Button
                onClick={() => sendMessage(inputMessage)}
                disabled={!inputMessage.trim()}
                className="h-8 w-8 p-0 rounded-full"
                style={{ backgroundColor: theme.primary }}
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Footer */}
          <div className="px-4 py-2 bg-gray-50 border-t border-gray-100">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <div className="flex items-center space-x-2">
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger className="w-20 h-6 text-xs border-none bg-transparent">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="es">🇪🇸 ES</SelectItem>
                    <SelectItem value="en">🇺🇸 EN</SelectItem>
                    <SelectItem value="fr">🇫🇷 FR</SelectItem>
                  </SelectContent>
                </Select>
                <span>Seguro y privado</span>
              </div>
              <div className="flex items-center space-x-1">
                <span>Powered by</span>
                <div 
                  className="w-4 h-4 rounded flex items-center justify-center"
                  style={{ backgroundColor: theme.primary }}
                >
                  <MessageCircle className="w-2 h-2 text-white" />
                </div>
                <span>AI Assistant</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Minimized State */}
      {isMinimized && (
        <div 
          className="bg-white rounded-full shadow-lg border border-gray-100 p-3 mb-4 cursor-pointer"
          onClick={() => setIsMinimized(false)}
        >
          <MessageCircle className="w-6 h-6" style={{ color: theme.primary }} />
        </div>
      )}

      {/* Chat Button */}
      {!isOpen && (
        <Button
          onClick={toggleChat}
          className="rounded-full w-14 h-14 shadow-lg border-2 border-white hover:scale-105 transition-transform"
          style={{ background: theme.gradient }}
        >
          <MessageCircle className="w-6 h-6 text-white" />
        </Button>
      )}
    </div>
  );
}