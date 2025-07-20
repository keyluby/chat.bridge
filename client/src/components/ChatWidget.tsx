import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, RotateCcw, Mic, Paperclip, Image, Minus } from 'lucide-react';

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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Helper function to send messages to webhook
  const sendMessageToWebhook = async (messageContent: string, messageType: string = 'text') => {
    if (!assistant.id || !assistant.n8nWebhookUrl) return;

    try {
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

      const response = await fetch(assistant.n8nWebhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(testPayload)
      });

      if (response.ok) {
        const responseText = await response.text();
        let responseData;

        try {
          responseData = JSON.parse(responseText);
        } catch {
          responseData = responseText;
        }

        let botMessage = '';
        if (typeof responseData === 'string') {
          botMessage = responseData;
        } else if (Array.isArray(responseData) && responseData.length > 0) {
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
      }
    } catch (error) {
      console.error('Error sending to webhook:', error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: 'Error al procesar tu mensaje. Por favor, inténtalo de nuevo.',
        sender: 'bot',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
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
    setIsLoading(true);

    // Send message to webhook using helper function
    await sendMessageToWebhook(messageContent, 'text');
    setIsLoading(false);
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
      const recorder = new MediaRecorder(stream);
      const audioChunks: Blob[] = [];

      recorder.ondataavailable = (event) => {
        audioChunks.push(event.data);
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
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
    if (isPreview) {
      // Preview mode - simulate response
      const audioMessage: Message = {
        id: Date.now().toString(),
        text: '🎤 Mensaje de audio (Vista previa)',
        sender: 'user',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, audioMessage]);

      setTimeout(() => {
        // En modo preview, simular análisis de audio para mostrar cómo funcionaría
        const simulatedTranscription = "Transcripción simulada: Hola, este es un mensaje de audio de prueba";
        
        const analysisLog: Message = {
          id: (Date.now() + 1).toString(),
          text: `📋 Log de análisis (solo vista previa): "${simulatedTranscription}"`,
          sender: 'bot',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, analysisLog]);
        
        const botResponse: Message = {
          id: (Date.now() + 2).toString(),
          text: 'En modo real, la transcripción se enviaría directamente al webhook N8N sin mostrarse aquí.',
          sender: 'bot',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, botResponse]);
      }, 1000);
      return;
    }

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
      // Crear FormData para enviar al servidor
      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.wav');

      // Procesar audio con AI
      const response = await fetch('/api/multimedia/process-audio', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Error al procesar audio');
      }

      const result = await response.json();
      const transcribedText = result.transcription.text;

      // Actualizar mensaje de procesamiento
      setMessages(prev => prev.map(msg => 
        msg.id === processingMessage.id 
          ? { ...msg, text: `🎤 Audio procesado y enviado` }
          : msg
      ));

      // Enviar texto transcrito al webhook como mensaje normal
      await sendMessageToWebhook(transcribedText, 'audio_transcription');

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

    if (isPreview) {
      // Preview mode - simulate response
      const fileMessage: Message = {
        id: Date.now().toString(),
        text: `📎 Archivo enviado: ${file.name} (Vista previa)`,
        sender: 'user',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, fileMessage]);

      setTimeout(() => {
        // En modo preview, simular análisis según tipo de archivo para mostrar cómo funcionaría
        let simulatedAnalysis = "";
        if (file.type.startsWith('image/')) {
          simulatedAnalysis = "Imagen analizada: Una captura de pantalla de una aplicación web con un chat widget azul. Objetos detectados: botones, texto, interfaz de usuario";
        } else if (file.type.startsWith('audio/')) {
          simulatedAnalysis = "Audio transcrito: Hola, este es un archivo de audio de prueba";
        } else {
          simulatedAnalysis = "Documento analizado: Contenido de texto extraído del archivo";
        }
        
        const analysisLog: Message = {
          id: (Date.now() + 1).toString(),
          text: `📋 Log de análisis (solo vista previa): "${simulatedAnalysis}"`,
          sender: 'bot',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, analysisLog]);
        
        const botResponse: Message = {
          id: (Date.now() + 2).toString(),
          text: 'En modo real, este análisis se enviaría directamente al webhook N8N sin mostrarse aquí.',
          sender: 'bot',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, botResponse]);
      }, 1500);
      
      event.target.value = '';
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

      // Actualizar mensaje indicando que se procesó
      setMessages(prev => prev.map(msg => 
        msg.id === processingMessage.id 
          ? { ...msg, text: `📎 Archivo procesado y enviado: ${file.name}` }
          : msg
      ));

      // Enviar contenido procesado al webhook
      await sendMessageToWebhook(processedContent, 'file_analysis');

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

          <div ref={messagesEndRef} />
        </div>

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