import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, RotateCcw, Mic, Paperclip, Image, Minus } from 'lucide-react';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot' | 'human';
  timestamp: Date;
  isLog?: boolean;
  hasIframe?: boolean;
  isNotification?: boolean;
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
  customColor?: string;
  position: 'bottom-left' | 'bottom-right';
  size: string;
  welcomeMessage: string;
  isActive: boolean;
  poweredByText?: string;
  brandName?: string;
  showPoweredBy?: boolean;
  assistantSubtext?: string;
  logoUrl?: string;
  headerBackgroundColor?: string;
  headerTextColor?: string;
  enableAudio?: boolean;
  enableFileUpload?: boolean;
  assistantIconUrl?: string;
  enableMessageBuffer?: boolean;
  bufferDelaySeconds?: number;
  enableHumanizedResponses?: boolean;
  responseDelaySeconds?: number;
  maxResponseMessages?: number;
}

interface ChatWidgetProps {
  assistant: Assistant;
  config: WidgetConfig;
  isPreview?: boolean;
  onClose?: () => void;
}

function ChatWidget({
  assistant,
  config,
  isPreview = false,
  onClose
}: ChatWidgetProps) {
  // Theme colors mapping
  const themeColors = {
    blue: '#3B82F6',
    green: '#10B981',
    orange: '#F59E0B',
    purple: '#8B5CF6'
  };

  const primaryColor = config.theme === 'custom' && config.customColor 
    ? config.customColor 
    : themeColors[config.theme as keyof typeof themeColors] || themeColors.blue;

  const headerBgColor = config.headerBackgroundColor || primaryColor;
  const headerTextColor = config.headerTextColor || '#ffffff';
  const assistantName = assistant.name;
  const position = config.position;
  const welcomeMessage = config.welcomeMessage;
  const assistantSubtext = config.assistantSubtext || 'AI Agent';

  // Log de configuración completa para depuración
  console.log('🔧 Widget config loaded:', {
    enableHumanizedResponses: config.enableHumanizedResponses,
    responseDelaySeconds: config.responseDelaySeconds,
    maxResponseMessages: config.maxResponseMessages,
    fullConfig: config
  });

  // Size configurations
  const sizeConfigs = {
    small: { width: '320px', height: '450px' },
    medium: { width: '384px', height: '512px' },
    large: { width: '448px', height: '600px' }
  };

  const currentSize = sizeConfigs[config.size as keyof typeof sizeConfigs] || sizeConfigs.medium;
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [conversationLoaded, setConversationLoaded] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const getSessionId = () => {
    // Try to get existing session from localStorage, or create new one
    if (!isPreview) {
      const existingSession = localStorage.getItem(`chatWidget_session_${assistant.id}`);
      if (existingSession) {
        return existingSession;
      }
    }
    return `session_${Math.random().toString(36).substr(2, 9)}`;
  };

  const sessionIdRef = useRef<string>(getSessionId());
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sistema de Buffer de mensajes
  const [messageBuffer, setMessageBuffer] = useState<string[]>([]);
  const messageBufferRef = useRef<string[]>([]);
  const [bufferTimeout, setBufferTimeout] = useState<NodeJS.Timeout | null>(null);
  const [bufferCountdown, setBufferCountdown] = useState<number>(0);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const bufferDelayMs = (config.bufferDelaySeconds || 5) * 1000; // Configurado por el usuario

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Load existing conversation on mount
  useEffect(() => {
    if (isPreview || conversationLoaded) return;

    // Store session in localStorage for persistence
    localStorage.setItem(`chatWidget_session_${assistant.id}`, sessionIdRef.current);

    // Load existing conversation
    loadExistingConversation();
  }, [assistant.id, isPreview, conversationLoaded]);

  const loadExistingConversation = async () => {
    try {
      const response = await fetch(`/api/conversations/status/${sessionIdRef.current}`);
      const data = await response.json();

      if (data.conversationId) {
        // Load conversation with messages
        const conversationResponse = await fetch(`/api/conversations/${data.conversationId}`);
        const conversation = await conversationResponse.json();

        if (conversation && conversation.messages) {
          const existingMessages: Message[] = conversation.messages.map((msg: any) => ({
            id: msg.id.toString(),
            text: msg.content,
            sender: msg.sender === 'ai' ? 'bot' : msg.sender,
            timestamp: new Date(msg.timestamp),
            isNotification: msg.metadata?.isNotification || false
          }));

          // Add welcome message if no messages exist
          if (existingMessages.length === 0) {
            existingMessages.unshift({
              id: '1',
              text: welcomeMessage,
              sender: 'bot',
              timestamp: new Date()
            });
          }

          setMessages(existingMessages);
          console.log('📥 Loaded existing conversation with', existingMessages.length, 'messages');
        }
      } else {
        // No existing conversation, show welcome message
        setMessages([{
          id: '1',
          text: welcomeMessage,
          sender: 'bot',
          timestamp: new Date()
        }]);
      }
    } catch (error) {
      console.log('Error loading conversation:', error);
      // Fallback to welcome message
      setMessages([{
        id: '1',
        text: welcomeMessage,
        sender: 'bot',
        timestamp: new Date()
      }]);
    } finally {
      setConversationLoaded(true);
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // WebSocket connection for real-time human messages
  useEffect(() => {
    if (isPreview) return; // No WebSocket for preview mode

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    let socket: WebSocket;

    const connectWebSocket = async () => {
      try {
        socket = new WebSocket(wsUrl);

        socket.onopen = async () => {
          console.log('💬 Widget WebSocket connected');

          // Get or create conversation first
          try {
            const statusResponse = await fetch(`/api/conversations/status/${sessionIdRef.current}`);
            const statusData = await statusResponse.json();

            let conversationId = statusData.conversationId;

            if (!conversationId) {
              // Create conversation if it doesn't exist
              const createResponse = await fetch('/api/conversations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  assistantId: assistant.id,
                  sessionId: sessionIdRef.current,
                  status: 'active'
                })
              });
              const createData = await createResponse.json();
              conversationId = createData.conversation?.id;
            }

            if (conversationId) {
              // Join conversation with proper ID
              socket.send(JSON.stringify({
                type: 'join_conversation',
                conversationId: conversationId,
                sessionId: sessionIdRef.current,
                agencyId: 1
              }));
              console.log('📞 Joined conversation:', conversationId);
            } else {
              // Fallback to session-based join
              socket.send(JSON.stringify({
                type: 'join_session',
                sessionId: sessionIdRef.current
              }));
              console.log('📞 Joined session:', sessionIdRef.current);
            }
          } catch (error) {
            console.log('Error joining WebSocket:', error);
            // Fallback join
            socket.send(JSON.stringify({
              type: 'join_session',
              sessionId: sessionIdRef.current
            }));
          }
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            console.log('📨 Widget received WebSocket message:', data);

            if (data.type === 'new_message' && data.message) {
              // Handle all new messages - both human and AI
              if (data.message.sender === 'human') {
                const humanMessage: Message = {
                  id: data.message.id.toString(),
                  text: data.message.content,
                  sender: 'human',
                  timestamp: new Date(data.message.timestamp)
                };

                setMessages(prev => {
                  // Evitar duplicados
                  const exists = prev.some(msg => msg.id === humanMessage.id);
                  if (exists) return prev;
                  return [...prev, humanMessage];
                });
                console.log('👤 Human message added to widget:', humanMessage);
              } else if (data.message.sender === 'ai') {
                const aiMessage: Message = {
                  id: data.message.id.toString(),
                  text: data.message.content,
                  sender: 'bot',
                  timestamp: new Date(data.message.timestamp)
                };

                setMessages(prev => {
                  // Evitar duplicados
                  const exists = prev.some(msg => msg.id === aiMessage.id);
                  if (exists) return prev;
                  return [...prev, aiMessage];
                });
                console.log('🤖 AI message added to widget:', aiMessage);
              }
            } else if (data.type === 'human_takeover_started') {
              // Show notification that human agent has taken control (solo una vez)
              console.log('🚨 Human takeover started');
              setMessages(prev => {
                // Verificar si ya existe una notificación similar reciente (usar localStorage para persistencia)
                const notificationKey = `takeover_${sessionIdRef.current}`;
                const lastNotification = localStorage.getItem(notificationKey);
                const fiveMinutesAgo = Date.now() - 300000; // 5 minutos
                
                if (lastNotification && parseInt(lastNotification) > fiveMinutesAgo) {
                  console.log('⚠️ Skipping duplicate human takeover notification (localStorage check)');
                  return prev;
                }
                
                // También verificar en mensajes actuales
                const recentNotification = prev.some(msg => 
                  msg.isNotification && 
                  msg.text.includes('agente humano se ha hecho cargo') &&
                  (Date.now() - new Date(msg.timestamp).getTime()) < 300000 // 5 minutos
                );
                if (recentNotification) {
                  console.log('⚠️ Skipping duplicate human takeover notification (message check)');
                  return prev;
                }

                // Guardar timestamp en localStorage
                localStorage.setItem(notificationKey, Date.now().toString());

                const humanNotification: Message = {
                  id: `takeover_${sessionIdRef.current}_${Date.now()}`,
                  text: '👤 Un agente humano se ha hecho cargo de esta conversación y te responderá pronto...',
                  sender: 'bot',
                  timestamp: new Date(),
                  isNotification: true
                };
                return [...prev, humanNotification];
              });
            } else if (data.type === 'human_takeover_ended') {
              // Show notification that AI has resumed control (solo una vez)
              console.log('🤖 Human takeover ended');
              setMessages(prev => {
                // Verificar si ya existe una notificación similar reciente (usar localStorage para persistencia)
                const notificationKey = `resume_${sessionIdRef.current}`;
                const lastNotification = localStorage.getItem(notificationKey);
                const fiveMinutesAgo = Date.now() - 300000; // 5 minutos
                
                if (lastNotification && parseInt(lastNotification) > fiveMinutesAgo) {
                  console.log('⚠️ Skipping duplicate AI resume notification (localStorage check)');
                  return prev;
                }
                
                // También verificar en mensajes actuales
                const recentNotification = prev.some(msg => 
                  msg.isNotification && 
                  (msg.text.includes('asistente IA ha retomado') || 
                   msg.text.includes('asistente AI ha retomado')) &&
                  (Date.now() - new Date(msg.timestamp).getTime()) < 300000 // 5 minutos
                );
                if (recentNotification) {
                  console.log('⚠️ Skipping duplicate AI resume notification (message check)');
                  return prev;
                }

                // Guardar timestamp en localStorage
                localStorage.setItem(notificationKey, Date.now().toString());

                const aiResumeNotification: Message = {
                  id: `resume_${sessionIdRef.current}_${Date.now()}`,
                  text: '🤖 El asistente IA ha retomado la conversación. ¡Estoy aquí para ayudarte!',
                  sender: 'bot',
                  timestamp: new Date(),
                  isNotification: true
                };
                return [...prev, aiResumeNotification];
              });
            }
          } catch (error) {
            console.log('Error parsing WebSocket message:', error);
          }
        };

        socket.onerror = (error) => {
          console.log('Widget WebSocket error:', error);
        };

        socket.onclose = () => {
          console.log('💬 Widget WebSocket disconnected');
          // Attempt to reconnect after 3 seconds
          setTimeout(connectWebSocket, 3000);
        };

      } catch (error) {
        console.log('Failed to establish Widget WebSocket connection:', error);
        // Retry connection after 5 seconds
        setTimeout(connectWebSocket, 5000);
      }
    };

    connectWebSocket();

    // Cleanup function
    return () => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [isPreview, assistant.id, conversationLoaded]);

  // Cleanup buffer timeout on unmount
  useEffect(() => {
    return () => {
      clearBufferTimeout();
    };
  }, []);

  // Función para limpiar el buffer timeout y countdown
  const clearBufferTimeout = () => {
    if (bufferTimeout) {
      clearTimeout(bufferTimeout);
      setBufferTimeout(null);
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setBufferCountdown(0);
  };

  // Función para enviar el buffer completo al webhook
  const flushMessageBuffer = async (includeMultimedia: string[] = []) => {
    const currentBuffer = messageBufferRef.current;

    if (currentBuffer.length === 0 && includeMultimedia.length === 0) return;

    // Combinar mensajes de texto con contenido multimedia procesado
    const allContent = [...currentBuffer, ...includeMultimedia];
    const combinedMessage = allContent.join('\n\n');

    // En modo preview, mostrar el buffer que se enviará
    if (isPreview && allContent.length > 1) {
      const bufferLog: Message = {
        id: Date.now().toString(),
        text: `📦 Buffer de mensajes enviado: ${allContent.length} elementos`,
        sender: 'bot',
        timestamp: new Date(),
        isLog: true
      };
      setMessages(prev => [...prev, bufferLog]);
    }

    // Enviar al webhook
    await sendMessageToWebhook(combinedMessage, 'conversation_buffer');

    // Limpiar el buffer
    setMessageBuffer([]);
    messageBufferRef.current = [];
    clearBufferTimeout();
  };

  // Función para agregar mensaje al buffer
  const addToMessageBuffer = (message: string) => {
    // Si el buffer está deshabilitado, enviar inmediatamente
    if (!config.enableMessageBuffer) {
      flushMessageBuffer([message]);
      return;
    }

    // Actualizar tanto el estado como la referencia
    const newBuffer = [...messageBufferRef.current, message];
    setMessageBuffer(newBuffer);
    messageBufferRef.current = newBuffer;

    // Cancelar timeout anterior si existe
    clearBufferTimeout();

    // Iniciar countdown visual
    setBufferCountdown(Math.ceil(bufferDelayMs / 1000));

    // Countdown visual cada segundo
    countdownIntervalRef.current = setInterval(() => {
      setBufferCountdown(prev => {
        if (prev <= 1) {
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // Establecer nuevo timeout para envío
    const newTimeout = setTimeout(() => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      setBufferCountdown(0);
      // Usar la referencia para obtener el buffer actual
      if (messageBufferRef.current.length > 0) {
        flushMessageBuffer();
      }
    }, bufferDelayMs);

    setBufferTimeout(newTimeout);
  };

  // Check if conversation is under human control
  const checkConversationStatus = async () => {
    try {
      const response = await fetch(`/api/conversations/status/${sessionIdRef.current}`);
      if (response.ok) {
        const data = await response.json();
        return data.isHumanTaken || false;
      }
    } catch (error) {
      console.log('Could not check conversation status:', error);
    }
    return false;
  };

  // Helper function to send messages to webhook
  const sendMessageToWebhook = async (messageContent: string, messageType: string = 'text') => {
    if (!assistant.id || !assistant.n8nWebhookUrl) return;

    // Check if conversation is under human control
    const isHumanControlled = await checkConversationStatus();
    if (isHumanControlled) {
      console.log('🚫 Conversation is under human control, not sending to AI webhook');

      // Still send user message to system for dashboard visibility
      try {
        await fetch('/api/webhook/conversation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assistantId: assistant.id,
            sessionId: sessionIdRef.current,
            userId: `user_${sessionIdRef.current}`,
            message: messageContent,
            sender: 'user',
            messageType
          })
        });
        console.log('✅ User message sent to dashboard during human control');
      } catch (err) {
        console.error('❌ Error sending user message to dashboard:', err);
      }

      // Show message that human is responding (only if not already shown recently)
        setMessages(prev => {
          const recentNotification = prev.some(msg => 
            msg.isNotification && 
            msg.text.includes('agente humano se ha hecho cargo') &&
            (Date.now() - new Date(msg.timestamp).getTime()) < 60000 // 60 segundos para evitar duplicados
          );

          if (!recentNotification) {
            const humanNotification: Message = {
              id: `human_control_${sessionIdRef.current}_${Date.now()}`,
              text: '👤 Un agente humano se ha hecho cargo de esta conversación y te responderá pronto...',
              sender: 'bot',
              timestamp: new Date(),
              isNotification: true
            };
            return [...prev, humanNotification];
          }
          return prev;
        });
      return;
    }

    try {
      // Solo enviar conversaciones reales (no preview) al sistema interno
      if (!isPreview) {
        // Enviar al sistema interno para mostrar en el dashboard del cliente
        await fetch('/api/webhook/conversation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assistantId: assistant.id,
            sessionId: sessionIdRef.current,
            userId: `user_${sessionIdRef.current}`,
            message: messageContent,
            sender: 'user',
            messageType
          })
        }).catch(err => console.log('Error sending to internal system:', err));
      }

      const testPayload = {
        message: messageContent,
        sessionId: sessionIdRef.current,
        timestamp: new Date().toISOString(),
        type: isPreview ? "preview" : "conversation",
        sender: "user",
        messageType: messageType
      };

      const headers: HeadersInit = {
        'Content-Type': 'application/json'
      };

      if (assistant.n8nWebhookSecret) {
        headers['Authorization'] = `Bearer ${assistant.n8nWebhookSecret}`;
      }

      console.log('🚀 Sending to webhook:', {
        url: assistant.n8nWebhookUrl,
        payload: testPayload,
        headers
      });

      const response = await fetch(assistant.n8nWebhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(testPayload)
      });

      console.log('📡 Response status:', response.status, response.statusText);

      if (response.ok) {
        const responseText = await response.text();
        console.log('✅ Webhook response received:', responseText);
        let responseData;

        try {
          responseData = JSON.parse(responseText);
          console.log('✅ Parsed response data:', responseData);
        } catch (parseError) {
          console.log('⚠️ Failed to parse JSON, using text response:', parseError);
          responseData = responseText;
        }

        let botMessage = '';
        if (typeof responseData === 'string') {
          botMessage = responseData;
          console.log('📝 Using string response:', botMessage);
        } else if (Array.isArray(responseData) && responseData.length > 0) {
          if (responseData[0].output) {
            botMessage = responseData[0].output;
            console.log('📝 Using output from array:', botMessage);
          } else if (responseData[0].message) {
            botMessage = responseData[0].message;
            console.log('📝 Using message from array:', botMessage);
          } else {
            botMessage = JSON.stringify(responseData[0], null, 2);
            console.log('📝 Using stringified array item:', botMessage);
          }
        } else if (responseData && responseData.output) {
          botMessage = responseData.output;
          console.log('📝 Using direct output:', botMessage);
        } else if (responseData && responseData.message) {
          botMessage = responseData.message;
          console.log('📝 Using direct message:', botMessage);
        } else {
          botMessage = JSON.stringify(responseData, null, 2);
          console.log('📝 Using stringified response:', botMessage);
        }

        console.log('🤖 Final bot message:', botMessage);
        console.log('🔧 Config check:', {
          enableHumanizedResponses: config.enableHumanizedResponses,
          messageLength: botMessage.length,
          shouldUseHumanized: config.enableHumanizedResponses && botMessage && botMessage.length > 100
        });

        // Check if humanized responses are enabled and the message is long enough to split
        if (config.enableHumanizedResponses && botMessage && botMessage.length > 100) {
          console.log('✨ Using humanized responses');
          // Send the message to be split into humanized responses
          sendHumanizedResponse(botMessage);
        } else {
          console.log('📝 Using single message response');

          // Save single AI response to database (only for real conversations)
          if (!isPreview && botMessage) {
            await fetch('/api/webhook/conversation', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                assistantId: assistant.id,
                sessionId: sessionIdRef.current,
                userId: `user_${sessionIdRef.current}`,
                message: botMessage,
                sender: 'ai',
                messageType: 'text'
              })
            }).catch(err => console.log('Error sending AI response to internal system:', err));
          }

          // Send as single message
          const botResponse: Message = {
            id: (Date.now() + 1).toString(),
            text: botMessage || 'Respuesta recibida del webhook',
            sender: 'bot',
            timestamp: new Date(),
            hasIframe: botMessage ? botMessage.includes('<iframe') : false
          };
          setMessages(prev => [...prev, botResponse]);
        }
      } else {
        console.error('❌ Webhook response not ok:', response.status, response.statusText);
        const errorText = await response.text();
        console.error('❌ Error response body:', errorText);
        throw new Error(`Webhook returned ${response.status}: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Error sending to webhook:', error);
      console.error('Webhook URL:', assistant.n8nWebhookUrl);
      console.error('Error details:', {
        message: (error as Error)?.message,
        name: (error as Error)?.name,
        stack: (error as Error)?.stack
      });
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: 'Error al procesar tu mensaje. Por favor, inténtalo de nuevo.',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    }
  };

  // Function to render message content with iframe support
  const renderMessageContent = (messageText: string) => {
    // Detect iframe tags in the message
    const iframeRegex = /<iframe[^>]*>.*?<\/iframe>/gi;
    const iframes = messageText.match(iframeRegex);

    if (!iframes) {
      // No iframes found, return normal text
      return <div className="leading-relaxed text-gray-800 text-sm whitespace-pre-wrap">{messageText}</div>;
    }

    // Split content by iframes and render them
    const parts = messageText.split(iframeRegex);
    const result = [];

    for (let i = 0; i < parts.length; i++) {
      // Add text part if it exists
      if (parts[i]) {
        result.push(
          <div key={`text-${i}`} className="leading-relaxed text-gray-800 text-sm whitespace-pre-wrap mb-2">
            {parts[i]}
          </div>
        );
      }

      // Add iframe if it exists
      if (i < iframes.length) {
        const iframeHtml = iframes[i];

        // Extract iframe attributes for security
        const srcMatch = iframeHtml.match(/src=['"]([^'"]*)['"]/i);
        const widthMatch = iframeHtml.match(/width=['"]([^'"]*)['"]/i);
        const heightMatch = iframeHtml.match(/height=['"]([^'"]*)['"]/i);

        if (srcMatch) {
          const src = srcMatch[1];
          const width = widthMatch ? widthMatch[1] : '100%';
          const height = heightMatch ? heightMatch[1] : '250';

          // Security check: only allow trusted domains
          const allowedDomains = [
            'youtube.com',
            'www.youtube.com',
            'youtu.be',
            'vimeo.com',
            'player.vimeo.com',
            'codepen.io',
            'codesandbox.io',
            'stackblitz.com',
            'replit.com',
            'docs.google.com',
            'forms.gle',
            'calendly.com',
            'drive.google.com',
            'loom.com',
            'figma.com',
            'miro.com',
            'canva.com'
          ];

          try {
            const url = new URL(src);
            const isAllowed = allowedDomains.some(domain => 
              url.hostname === domain || url.hostname.endsWith('.' + domain)
            );

            console.log('🔍 Iframe security check:', {
              src: src,
              hostname: url.hostname,
              isAllowed: isAllowed,
              allowedDomains: allowedDomains
            });

            if (isAllowed) {
            result.push(
              <div key={`iframe-${i}`} className="my-3">
                <iframe
                  src={src}
                  width={width}
                  height={height}
                  frameBorder="0"
                  allowFullScreen
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  className="rounded-lg border border-gray-200 w-full max-w-full"
                  style={{ maxWidth: '100%', height: height + 'px' }}
                  title={`Contenido embebido ${i + 1}`}
                />
              </div>
            );
            } else {
              result.push(
                <div key={`iframe-warning-${i}`} className="my-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-yellow-800 text-sm">
                    🔒 Contenido embebido bloqueado por seguridad. Dominio no permitido: {url.hostname}
                  </p>
                  <details className="mt-2">
                    <summary className="text-xs text-yellow-600 cursor-pointer">Ver código iframe</summary>
                    <pre className="text-xs text-gray-600 mt-1 bg-gray-50 p-2 rounded overflow-x-auto">
                      {iframeHtml}
                    </pre>
                  </details>
                </div>
              );
            }
          } catch (error) {
            console.error('Error parsing iframe URL:', error);
            result.push(
              <div key={`iframe-error-${i}`} className="my-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-800 text-sm">
                  ❌ Error al procesar iframe: URL inválida
                </p>
                <details className="mt-2">
                  <summary className="text-xs text-red-600 cursor-pointer">Ver código iframe</summary>
                  <pre className="text-xs text-gray-600 mt-1 bg-gray-50 p-2 rounded overflow-x-auto">
                    {iframeHtml}
                  </pre>
                </details>
              </div>
            );
          }
        }
      }
    }

    return <div>{result}</div>;
  };

  // Function to send humanized responses (split into multiple messages with delays)
  const sendHumanizedResponse = async (botMessage: string) => {
    console.log('🤖 Starting humanized response process for:', botMessage);
    try {
      // Call the API to split the message into multiple parts
      const response = await fetch('/api/multimedia/split-response', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          response: botMessage,
          maxMessages: config.maxResponseMessages || 4
        })
      });

      if (response.ok) {
        const data = await response.json();
        const { messages } = data;
        const delayMs = (config.responseDelaySeconds || 2) * 1000;

        console.log('✨ Split into messages:', messages.length);

        // Send each message with a delay and typing indicator
        for (let i = 0; i < messages.length; i++) {
          // Show typing indicator before each message (except the first one)
          if (i > 0) {
            setTimeout(() => {
              setIsTyping(true);
            }, (i - 1) * delayMs + 500); // Show typing slightly before the delay ends
          }

          // Send the actual message
          setTimeout(async () => {
            setIsTyping(false); // Hide typing indicator

            const messageContent = messages[i];
            const botResponse: Message = {
              id: `${Date.now()}_${i}`,
              text: messageContent,
              sender: 'bot',
              timestamp: new Date(),
              hasIframe: messageContent ? messageContent.includes('<iframe') : false
            };

            console.log(`📨 Humanized message ${i + 1}/${messages.length}:`, {
              content: messageContent.substring(0, 100) + '...',
              hasIframe: botResponse.hasIframe
            });

            setMessages(prev => [...prev, botResponse]);

            // CRITICAL: Save each humanized message to database (only for real conversations)
            if (!isPreview && messageContent) {
              await fetch('/api/webhook/conversation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  assistantId: assistant.id,
                  sessionId: sessionIdRef.current,
                  userId: `user_${sessionIdRef.current}`,
                  message: messageContent,
                  sender: 'ai',
                  messageType: 'text',
                  metadata: {
                    humanized: true,
                    partNumber: i + 1,
                    totalParts: messages.length,
                    originalMessage: i === 0 ? botMessage : undefined
                  }
                })
              }).catch(err => console.log(`Error saving humanized message ${i + 1} to database:`, err));
            }

            // Add preview log if enabled
            if (isPreview) {
              console.log(`Humanized message ${i + 1}/${messages.length}:`, messageContent);
            }
          }, i * delayMs);
        }
      } else {
        console.error('Failed to split response, status:', response.status);
        throw new Error('Failed to split response');
      }
    } catch (error) {
      console.error('Error sending humanized response:', error);

      // Fallback: send original message
      setIsTyping(false);
      const botResponse: Message = {
        id: (Date.now() + 1).toString(),
        text: botMessage || 'Respuesta recibida del webhook',
        sender: 'bot',
        timestamp: new Date(),
        hasIframe: botMessage ? botMessage.includes('<iframe') : false
      };
      setMessages(prev => [...prev, botResponse]);
    }
  };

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

    // Agregar mensaje al buffer en lugar de enviarlo inmediatamente
    addToMessageBuffer(messageContent);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSendMessage();
    }
  };

  // Funciones para grabación de audio
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Try different audio formats for better compatibility
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
        mimeType = 'audio/ogg;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      }

      console.log('🎤 Recording with mime type:', mimeType);

      const recorder = new MediaRecorder(stream, { mimeType });
      const audioChunks: Blob[] = [];

      recorder.ondataavailable = (event) => {
        audioChunks.push(event.data);
      };

      recorder.onstop = () => {
        // Use the actual recording mime type instead of forcing wav
        const audioBlob = new Blob(audioChunks, { type: mimeType });
        console.log('🎤 Audio recorded:', {
          size: audioBlob.size,
          type: audioBlob.type
        });
        handleAudioMessage(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch (error) {
      console.error('Error al acceder al micrófono:', error);
      // Agregar mensaje de error al chat
      const errorMessage: Message = {
        id: Date.now().toString(),
        text: 'No se pudo acceder al micrófono. Por favor, verifica los permisos.',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    }
  };

  const stopRecording = () => {
    if (mediaRecorder) {
      mediaRecorder.stop();
      setMediaRecorder(null);
      setIsRecording(false);
    }
  };

  const handleAudioMessage = async (audioBlob: Blob) => {

    // Agregar mensaje indicando procesamiento
    const processingMessage: Message = {
      id: Date.now().toString(),
      text: '🎤 Procesando audio...',
      sender: 'user',
      timestamp: new Date()
    };
    setMessages(prev => [...prev, processingMessage]);
    setIsLoading(true);

    try {
      // Log de información de debugging
      console.log('🎤 Processing audio:', {
        size: audioBlob.size,
        type: audioBlob.type
      });

      // Crear FormData para enviar al servidor
      const formData = new FormData();
      // Use the actual file extension based on mime type
      const fileExt = audioBlob.type.includes('webm') ? 'webm' : 
                      audioBlob.type.includes('ogg') ? 'ogg' : 
                      audioBlob.type.includes('mp4') ? 'mp4' : 'wav';
      formData.append('file', audioBlob, `audio.${fileExt}`);

      // Procesar audio con AI
      const response = await fetch('/api/multimedia/process-audio', {
        method: 'POST',
        body: formData
      });

      console.log('🎤 Audio processing response:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('🎤 Audio processing failed:', response.status, errorText);
        throw new Error(`Error al procesar audio: ${response.status} - ${errorText}`);
      }

      const result = await response.json();
      console.log('🎤 Audio processing result:', result);
      const transcribedText = result.transcription.text;

      // En modo preview, mostrar log del análisis real
      if (isPreview) {
        setMessages(prev => prev.map(msg => 
          msg.id === processingMessage.id 
            ? { ...msg, text: `🎤 Audio transcrito` }
            : msg
        ));

        const analysisLog: Message = {
          id: (Date.now() + 1).toString(),
          text: `📋 Log de análisis: "${transcribedText}"`,
          sender: 'bot',
          timestamp: new Date(),
          isLog: true
        };
        setMessages(prev => [...prev, analysisLog]);
      } else {
        // En modo real, solo confirmar procesamiento
        setMessages(prev => prev.map(msg => 
          msg.id === processingMessage.id 
            ? { ...msg, text: `🎤 Audio procesado y enviado` }
            : msg
        ));
      }

      // Agregar transcripción al buffer (respetando configuración de buffer)
      addToMessageBuffer(transcribedText);

    } catch (error) {
      console.error('Error processing audio:', error);
      setMessages(prev => prev.map(msg => 
        msg.id === processingMessage.id 
          ? { ...msg, text: '🎤 Error al procesar audio' }
          : msg
      ));

      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: 'No se pudo procesar el mensaje de audio. Por favor, inténtalo de nuevo.',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    }
    setIsLoading(false);
  };

  // Función para manejar archivos con procesamiento multimedia
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validar tamaño del archivo (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      const errorMessage: Message = {
        id: Date.now().toString(),
        text: 'El archivo es demasiado grande. El tamaño máximo permitido es 10MB.',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
      return;
    }



    // Agregar mensaje indicando procesamiento
    const processingMessage: Message = {
      id: Date.now().toString(),
      text: `📎 Procesando archivo: ${file.name}...`,
      sender: 'user',
      timestamp: new Date()
    };
    setMessages(prev => [...prev, processingMessage]);
    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      let endpoint = '';
      let processedContent = '';

      // Determinar endpoint según tipo de archivo
      if (file.type.startsWith('image/')) {
        endpoint = '/api/multimedia/process-image';
      } else if (file.type.startsWith('audio/')) {
        endpoint = '/api/multimedia/process-audio';
      } else {
        endpoint = '/api/multimedia/process-document';
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Error al procesar archivo');
      }

      const result = await response.json();

      // Procesar resultado según tipo
      if (file.type.startsWith('image/')) {
        const { analysis } = result;
        processedContent = `Imagen analizada: "${analysis.description}". Objetos detectados: ${analysis.objects.join(', ')}`;
        if (analysis.text) {
          processedContent += `. Texto en imagen: "${analysis.text}"`;
        }
      } else if (file.type.startsWith('audio/')) {
        const { transcription } = result;
        processedContent = transcription.text;
      } else {
        processedContent = result.analysis;
      }

      // En modo preview, mostrar log del análisis real
      if (isPreview) {
        setMessages(prev => prev.map(msg => 
          msg.id === processingMessage.id 
            ? { ...msg, text: `📎 Archivo procesado: ${file.name}` }
            : msg
        ));

        const analysisLog: Message = {
          id: (Date.now() + 1).toString(),
          text: `📋 Log de análisis: "${processedContent}"`,
          sender: 'bot',
          timestamp: new Date(),
          isLog: true
        };
        setMessages(prev => [...prev, analysisLog]);
      } else {
        // En modo real, solo confirmar procesamiento
        setMessages(prev => prev.map(msg => 
          msg.id === processingMessage.id 
            ? { ...msg, text: `📎 Archivo procesado y enviado: ${file.name}` }
            : msg
        ));
      }

      // Agregar análisis al buffer (respetando configuración de buffer)
      addToMessageBuffer(processedContent);

    } catch (error) {
      console.error('Error processing file:', error);
      setMessages(prev => prev.map(msg => 
        msg.id === processingMessage.id 
          ? { ...msg, text: `📎 Error al procesar: ${file.name}` }
          : msg
      ));

      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: 'No se pudo procesar el archivo. Por favor, inténtalo de nuevo.',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    }

    setIsLoading(false);
    event.target.value = '';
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

  // Widget minimizado o cerrado
  if ((!isOpen || isMinimized) && !isPreview) {
    return (
      <div className={containerClasses}>
        <button
          onClick={() => {
            if (isMinimized) {
              setIsMinimized(false);
            } else {
              setIsOpen(true);
            }
          }}
          className="w-16 h-16 rounded-full shadow-xl hover:scale-105 transition-all duration-200 flex items-center justify-center text-white relative"
          style={{ backgroundColor: primaryColor }}
          title={`Abrir chat con ${assistantName}`}
        >
          {config.assistantIconUrl ? (
            <img 
              src={config.assistantIconUrl} 
              alt={assistantName}
              className="w-12 h-12 rounded-full object-cover"
            />
          ) : config.logoUrl ? (
            <img 
              src={config.logoUrl} 
              alt={assistantName}
              className="w-12 h-12 rounded-full object-cover"
            />
          ) : (
            <div className="text-lg font-bold">
              {assistantName.charAt(0)}
            </div>
          )}
          {/* Indicador de estado en línea */}
          <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white"></div>
        </button>
      </div>
    );
  }

  return (
    <div className={containerClasses}>
      <div 
        className="bg-white rounded-xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden"
        style={{ 
          width: isPreview ? '384px' : currentSize.width, 
          height: isPreview ? '512px' : currentSize.height 
        }}
      >
        {/* Header - Personalizable */}
        <div 
          className="border-b border-gray-200 px-4 py-3 flex items-center justify-between"
          style={{ backgroundColor: headerBgColor }}
        >
          <div className="flex items-center gap-3">
            {config.logoUrl ? (
              <img 
                src={config.logoUrl} 
                alt={assistantName} 
                className="w-9 h-9 rounded-full object-cover"
              />
            ) : (
              <div 
                className="w-9 h-9 rounded-full flex items-center justify-center font-medium"
                style={{ 
                  backgroundColor: config.assistantIconUrl ? 'transparent' : primaryColor,
                  color: headerTextColor,
                  backgroundImage: config.assistantIconUrl ? `url(${config.assistantIconUrl})` : 'none',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                }}
              >
                {!config.assistantIconUrl && assistantName.charAt(0)}
              </div>
            )}
            <div>
              <h3 className="font-semibold text-sm" style={{ color: headerTextColor }}>
                {assistantName}
              </h3>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                <span className="text-xs" style={{ color: headerTextColor, opacity: 0.8 }}>
                  {assistantSubtext}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setMessages([{ id: '1', text: welcomeMessage, sender: 'bot', timestamp: new Date() }])}
              className="p-1.5 hover:bg-black hover:bg-opacity-10 rounded-lg transition-colors"
              style={{ color: headerTextColor }}
              title="Reiniciar conversación"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            {!isPreview && (
              <>
                <button
                  onClick={() => setIsMinimized(true)}
                  className="p-1.5 hover:bg-black hover:bg-opacity-10 rounded-lg transition-colors"
                  style={{ color: headerTextColor }}
                  title="Minimizar chat"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    if (onClose) {
                      onClose();
                    } else {
                      setIsOpen(false);
                    }
                  }}
                  className="p-1.5 hover:bg-black hover:bg-opacity-10 rounded-lg transition-colors"
                  style={{ color: headerTextColor }}
                  title="Cerrar chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </>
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
                    style={{ 
                      backgroundColor: config.assistantIconUrl ? 'transparent' : primaryColor,
                      backgroundImage: config.assistantIconUrl ? `url(${config.assistantIconUrl})` : 'none',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center'
                    }}
                  >
                    {!config.assistantIconUrl && assistantName.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-gray-900 text-sm">{assistantName}</span>
                      <div className="flex items-center gap-1">
                        <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                        <span className="text-xs text-gray-500">{assistantSubtext}</span>
                      </div>
                    </div>
                    <div className={`${
                      message.isLog 
                        ? 'text-gray-500 text-xs italic' 
                        : ''
                    }`}>
                      {message.isLog ? (
                        <div className="leading-relaxed text-gray-500 text-xs italic">
                          {message.text}
                        </div>
                      ) : (
                        renderMessageContent(message.text)
                      )}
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

              {message.sender === 'human' && (
                <div className="flex items-start gap-3">
                  <div 
                    className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-medium flex-shrink-0"
                    style={{ backgroundColor: '#F59E0B' }}
                  >
                    👤
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-gray-900 text-sm">Agente Humano</span>
                      <div className="flex items-center gap-1">
                        <div className="w-1.5 h-1.5 bg-orange-500 rounded-full"></div>
                        <span className="text-xs text-gray-500">En línea</span>
                      </div>
                    </div>
                    <div className="leading-relaxed text-gray-800 text-sm whitespace-pre-wrap">
                      {message.text}
                    </div>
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
                style={{ 
                  backgroundColor: config.assistantIconUrl ? 'transparent' : primaryColor,
                  backgroundImage: config.assistantIconUrl ? `url(${config.assistantIconUrl})` : 'none',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                }}
              >
                {!config.assistantIconUrl && assistantName.charAt(0)}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-medium text-gray-900 text-sm">{assistantName}</span>
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                    <span className="text-xs text-gray-500">{assistantSubtext}</span>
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

          {/* Typing indicator for humanized responses */}
          {isTyping && (
            <div className="flex items-start gap-3">
              <div 
                className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-medium flex-shrink-0"
                style={{ 
                  backgroundColor: config.assistantIconUrl ? 'transparent' : primaryColor,
                  backgroundImage: config.assistantIconUrl ? `url(${config.assistantIconUrl})` : 'none',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                }}
              >
                {!config.assistantIconUrl && assistantName.charAt(0)}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-medium text-gray-900 text-sm">{assistantName}</span>
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
                    <span className="text-xs text-gray-500">{assistantSubtext}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-gray-500 text-sm">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                  </div>
                  <span>escribiendo...</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Buffer indicator */}
        {messageBuffer.length > 0 && isPreview && config.enableMessageBuffer && (
          <div className="px-4 py-2 bg-blue-50 border-t border-blue-100">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
              <span className="text-xs text-blue-600 italic">
                {messageBuffer.length} mensaje{messageBuffer.length > 1 ? 's' : ''} en buffer, enviando en {bufferCountdown}s...
              </span>
            </div>
          </div>
        )}

        {/* Input area - Con opciones de archivos y audio */}
        <div className="border-t border-gray-100 p-4 bg-white">
          <div className="flex items-end gap-3">
            <div className="flex-1 relative">
              <input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Envía un mensaje..."
                disabled={isLoading}
                className="w-full px-4 py-3 pr-12 bg-gray-50 border-0 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-100 transition-all disabled:opacity-50"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {(config.enableAudio || config.enableFileUpload) && (
                  <div className="flex items-center gap-1 mr-2">
                    {config.enableFileUpload && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          onChange={handleFileUpload}
                          className="hidden"
                          accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.gif"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
                          title="Adjuntar archivo"
                        >
                          <Paperclip className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {config.enableAudio && (
                      <button
                        type="button"
                        onClick={isRecording ? stopRecording : startRecording}
                        className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                          isRecording 
                            ? 'text-red-500 hover:text-red-600 animate-pulse' 
                            : 'text-gray-400 hover:text-gray-600'
                        }`}
                        title={isRecording ? "Detener grabación" : "Grabar audio"}
                      >
                        <Mic className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
                <button
                  onClick={handleSendMessage}
                  disabled={!inputValue.trim() || isLoading}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Footer - Con opción de mostrar/ocultar */}
          {config.showPoweredBy !== false && (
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
          )}
        </div>
      </div>
    </div>
  );
}

export default ChatWidget;