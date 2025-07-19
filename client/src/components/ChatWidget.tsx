
import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Minimize2, RotateCcw } from 'lucide-react';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: Date;
}

interface ChatWidgetProps {
  assistantName?: string;
  primaryColor?: string;
  position?: 'bottom-left' | 'bottom-right';
  welcomeMessage?: string;
}

export default function ChatWidget({
  assistantName = 'AI Assistant',
  primaryColor = '#3B82F6',
  position = 'bottom-right',
  welcomeMessage = '¡Hola! ¿Cómo puedo ayudarte hoy?'
}: ChatWidgetProps) {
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
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = () => {
    if (!inputValue.trim()) return;

    const newMessage: Message = {
      id: Date.now().toString(),
      text: inputValue,
      sender: 'user',
      timestamp: new Date()
    };

    setMessages(prev => [...prev, newMessage]);
    setInputValue('');

    // Simulate bot response
    setTimeout(() => {
      const botResponse: Message = {
        id: (Date.now() + 1).toString(),
        text: 'Gracias por tu mensaje. ¿En qué más puedo asistirte?',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, botResponse]);
    }, 1000);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSendMessage();
    }
  };

  const positionClasses = position === 'bottom-right' 
    ? 'bottom-5 right-5' 
    : 'bottom-5 left-5';

  if (!isOpen) {
    return (
      <div className={`fixed ${positionClasses} z-50`}>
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
    <div className={`fixed ${positionClasses} z-50`}>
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
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages - Clean style like Droxy */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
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
                className="w-full px-4 py-3 pr-12 bg-gray-50 border-0 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition-all"
              />
              <button
                onClick={handleSendMessage}
                disabled={!inputValue.trim()}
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
              <span>Powered by</span>
              <div className="flex items-center gap-1">
                <div 
                  className="w-4 h-4 rounded-sm flex items-center justify-center text-white text-xs font-bold"
                  style={{ backgroundColor: primaryColor }}
                >
                  {assistantName.charAt(0)}
                </div>
                <span className="font-medium text-gray-600">{assistantName}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
