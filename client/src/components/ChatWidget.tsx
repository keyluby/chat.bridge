import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, RotateCcw } from 'lucide-react';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: Date;
}

interface Assistant {
  id: number;
  name: string;
  logo?: string;
  n8nWebhookUrl?: string;
  n8nWebhookSecret?: string;
}

interface WidgetConfig {
  theme: string;
  position: 'bottom-left' | 'bottom-right';
  size: string;
  welcomeMessage: string;
  isActive: boolean;
  poweredByText?: string;
  brandName?: string;
}

interface ChatWidgetProps {
  assistant: Assistant;
  config: WidgetConfig;
  isPreview?: boolean;
}

function ChatWidget({
  assistant,
  config,
  isPreview = false
}: ChatWidgetProps) {
  // Theme colors mapping
  const themeColors = {
    blue: '#3B82F6',
    green: '#10B981',
    orange: '#F59E0B',
    purple: '#8B5CF6'
  };

  const primaryColor = themeColors[config.theme as keyof typeof themeColors] || themeColors.blue;
  const assistantName = assistant.name;
  const position = config.position;
  const welcomeMessage = config.welcomeMessage;
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      text: welcomeMessage,
      sender: 'bot',
      timestamp: new Date()
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string>(`session_${Math.random().toString(36).substr(2, 9)}`);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async () => {
    if (!inputValue.trim()) return;

    const newMessage: Message = {
      id: Date.now().toString(),
      text: inputValue,
      sender: 'user',
      timestamp: new Date()
    };

    setMessages(prev => [...prev, newMessage]);
    const messageContent = inputValue;
    setInputValue('');
    setIsLoading(true);

    // If we have an assistant and webhook, send to webhook (both preview and live mode)
    if (assistant.id && assistant.n8nWebhookUrl) {
      try {
        // Send directly to the webhook URL instead of through our API
        const testPayload = {
          message: messageContent,
          sessionId: sessionIdRef.current,
          timestamp: new Date().toISOString(),
          type: isPreview ? "preview" : "conversation",
          sender: "user"
        };

        const headers: HeadersInit = {
          'Content-Type': 'application/json'
        };

        // Add webhook secret if available
        if (assistant.n8nWebhookSecret) {
          headers['Authorization'] = `Bearer ${assistant.n8nWebhookSecret}`;
        }

        const response = await fetch(assistant.n8nWebhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(testPayload)
        });

        if (response.ok) {
          // Try to parse the response from webhook
          const responseText = await response.text();
          let responseData;

          try {
            responseData = JSON.parse(responseText);
          } catch {
            responseData = responseText;
          }

          // Create bot response with webhook data
          let botMessage = '';
          if (typeof responseData === 'string') {
            botMessage = responseData;
          } else if (Array.isArray(responseData) && responseData.length > 0) {
            // Si es un array, extraer el output del primer elemento
            if (responseData[0].output) {
              botMessage = responseData[0].output;
            } else if (responseData[0].message) {
              botMessage = responseData[0].message;
            } else {
              botMessage = JSON.stringify(responseData[0], null, 2);
            }
          } else if (responseData && responseData.output) {
            botMessage = responseData.output;
          } else if (responseData && responseData.message) {
            botMessage = responseData.message;
          } else {
            botMessage = JSON.stringify(responseData, null, 2);
          }

          const botResponse: Message = {
            id: (Date.now() + 1).toString(),
            text: botMessage || 'Respuesta recibida del webhook',
            sender: 'bot',
            timestamp: new Date()
          };

          setMessages(prev => [...prev, botResponse]);
          setIsLoading(false);
        } else {
          throw new Error(`Webhook error: ${response.status} ${response.statusText}`);
        }

      } catch (error) {
        console.error('Error sending message:', error);
        const errorMessage: Message = {
          id: (Date.now() + 1).toString(),
          text: 'Lo siento, ocurrió un error al enviar tu mensaje. Por favor, inténtalo de nuevo.',
          sender: 'bot',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, errorMessage]);
        setIsLoading(false);
      }
    } else {
      // Preview mode - simulate bot response
      setTimeout(() => {
        const botResponse: Message = {
          id: (Date.now() + 1).toString(),
          text: 'Gracias por tu mensaje. ¿En qué más puedo asistirte?',
          sender: 'bot',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, botResponse]);
        setIsLoading(false);
      }, 1000);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSendMessage();
    }
  };

  // WebSocket connection for real-time responses (only in production mode)
  useEffect(() => {
    if (!assistant.id || isPreview || !assistant.n8nWebhookUrl) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    let socket: WebSocket;

    try {
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        console.log('WebSocket connected');
        // Join conversation
        socket.send(JSON.stringify({
          type: 'join_conversation',
          assistantId: assistant.id,
          sessionId: sessionIdRef.current
        }));
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'new_message' && data.message.sender === 'ai') {
            // Extraer el contenido del campo output si existe
            let responseContent = 'Respuesta recibida del servidor';

            if (data.message) {
              try {
                let messageData = data.message;
                
                // Si es un string, intentar parsearlo como JSON
                if (typeof messageData === 'string') {
                  try {
                    messageData = JSON.parse(messageData);
                  } catch {
                    responseContent = messageData;
                    return;
                  }
                }
                
                // Si es un array, extraer el output del primer elemento
                if (Array.isArray(messageData) && messageData.length > 0) {
                  if (messageData[0].output) {
                    responseContent = messageData[0].output;
                  } else if (messageData[0].message) {
                    responseContent = messageData[0].message;
                  } else {
                    responseContent = JSON.stringify(messageData[0], null, 2);
                  }
                } else if (messageData && messageData.output) {
                  responseContent = messageData.output;
                } else if (messageData && messageData.message) {
                  responseContent = messageData.message;
                } else {
                  responseContent = JSON.stringify(messageData, null, 2);
                }
              } catch (error) {
                responseContent = typeof data.message === 'string' ? data.message : JSON.stringify(data.message, null, 2);
              }
            }

            const botMessage: Message = {
              id: data.message.id || Date.now().toString(),
              text: responseContent,
              sender: 'bot',
              timestamp: new Date(data.message.createdAt || Date.now())
            };
            setMessages(prev => [...prev, botMessage]);
            setIsLoading(false);
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      socket.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

    } catch (error) {
      console.error('Error creating WebSocket connection:', error);
    }

    return () => {
      if (socket) {
        socket.close();
      }
    };
  }, [assistant.id, assistant.n8nWebhookUrl, isPreview]);

  const positionClasses = position === 'bottom-right' 
    ? 'bottom-5 right-5' 
    : 'bottom-5 left-5';

  // If it's preview mode, center the widget
  const containerClasses = isPreview 
    ? 'flex items-center justify-center w-full h-full' 
    : `fixed ${positionClasses} z-50`;

  if (!isOpen && !isPreview) {
    return (
      <div className={containerClasses}>
        <button
          onClick={() => setIsOpen(true)}
          className="w-16 h-16 rounded-full shadow-xl hover:scale-105 transition-all duration-200 flex items-center justify-center text-white"
          style={{ backgroundColor: primaryColor }}
        >
          <MessageCircle className="w-7 h-7" />
        </button>
      </div>
    );
  }

  return (
    <div className={containerClasses}>
      <div className="bg-white rounded-xl shadow-2xl border border-gray-200 w-96 h-[32rem] flex flex-col overflow-hidden">
        {/* Header - Droxy style */}
        <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div 
              className="w-9 h-9 rounded-full flex items-center justify-center text-white font-medium"
              style={{ backgroundColor: primaryColor }}
            >
              {assistantName.charAt(0)}
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm">{assistantName}</h3>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                <span className="text-xs text-gray-500">AI Agent</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setMessages([{ id: '1', text: welcomeMessage, sender: 'bot', timestamp: new Date() }])}
              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            {!isPreview && (
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Messages - Clean style like Droxy */}
        <div className="flex-1 overflow-y-auto p-2 space-y-4 bg-white"> {/* Reduced padding here */}
          {messages.map((message) => (
            <div key={message.id} className="space-y-2">
              {message.sender === 'bot' && (
                <div className="flex items-start gap-3">
                  <div 
                    className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-medium flex-shrink-0"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {assistantName.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-gray-900 text-sm">{assistantName}</span>
                      <div className="flex items-center gap-1">
                        <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                        <span className="text-xs text-gray-500">AI Agent</span>
                      </div>
                    </div>
                    <div className="text-gray-800 text-sm leading-relaxed">
                      {message.text}
                    </div>
                  </div>
                </div>
              )}

              {message.sender === 'user' && (
                <div className="flex justify-end">
                  <div 
                    className="max-w-[80%] px-4 py-2 rounded-2xl text-white text-sm"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {message.text}
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Loading indicator */}
          {isLoading && (
            <div className="flex items-start gap-3">
              <div 
                className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-medium flex-shrink-0"
                style={{ backgroundColor: primaryColor }}
              >
                {assistantName.charAt(0)}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-medium text-gray-900 text-sm">{assistantName}</span>
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                    <span className="text-xs text-gray-500">AI Agent</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-gray-500 text-sm">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                  </div>
                  <span>Escribiendo...</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input area - Modern style */}
        <div className="border-t border-gray-100 p-4 bg-white">
          <div className="flex items-end gap-3">
            <div className="flex-1 relative">
              <input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Send a message..."
                disabled={isLoading}
                className="w-full px-4 py-3 pr-12 bg-gray-50 border-0 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition-all disabled:opacity-50"
              />
              <button
                onClick={handleSendMessage}
                disabled={!inputValue.trim() || isLoading}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ backgroundColor: primaryColor }}
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Footer - Clean branding like Droxy */}
          <div className="flex items-center justify-center mt-3 pt-2">
            <div className="flex items-center gap-1.5 text-xs text-gray-400">
              <span>{config.poweredByText || 'Powered by'}</span>
              <div className="flex items-center gap-1">
                {assistant.logo ? (
                  <img 
                    src={assistant.logo} 
                    alt={assistantName} 
                    className="w-4 h-4 rounded object-cover"
                  />
                ) : (
                  <div 
                    className="w-4 h-4 rounded-sm flex items-center justify-center text-white text-xs font-bold"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {assistantName.charAt(0)}
                  </div>
                )}
                <span className="font-medium text-gray-600">{config.brandName || assistantName}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChatWidget;