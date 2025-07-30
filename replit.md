# replit.md

## Overview

This is a full-stack web application called "ChatBridge" that enables digital agencies to create and manage AI chatbot assistants for their clients. The application allows agencies to build customizable chat widgets that can be embedded on client websites, with features for real-time messaging, human takeover capabilities, and N8N webhook integrations.

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes

### Complete Channel Management Separation Implementation (July 30, 2025)
- **Assistant Channel Configuration Page**: Created dedicated assistant-channels.tsx page for comprehensive channel management with full social media integration functionality
- **Button Replacement**: Changed "Analítica" button to "Canales" in client assistant cards with MessageSquare icon for better UX
- **Channel-Specific Configuration**: Implemented tabbed interface for WhatsApp, Facebook, and Instagram channel-specific settings with advanced feature controls
- **Advanced Feature Controls**: Added granular feature switches for each channel including humanized responses, message buffering, multimedia processing, and platform-specific options
- **Real-time Channel Status**: Shows connection status badges for each social media platform integration with proper status indicators
- **Message Origin Identification**: Prepared framework for identifying message types (text, audio, image, document) and origins before webhook processing
- **Navigation Enhancement**: Updated routing to use /assistant/:id/channels for better organization and user experience
- **Platform-Specific Features**: Different feature sets per platform (e.g., WhatsApp supports audio transcription, Facebook/Instagram do not)
- **Alert System**: Added informational alerts when channels are not configured with quick setup links and comprehensive integration guides
- **Complete Separation**: Successfully migrated all "Canales" tab content from widget configuration to dedicated channels page while preserving full functionality
- **Widget Configuration Simplification**: Removed "Canales" tab from widget configuration completely, achieving clean separation between widget appearance and channel management
- **Import Path Corrections**: Fixed all import paths for social media integration components to ensure proper functionality in dedicated channels page

### Complete Social Media Integration Implementation (July 24, 2025)
- **Facebook Messenger Integration**: Fully implemented Meta Graph API integration with real webhook endpoints and frontend components
- **Instagram Direct Integration**: Complete Instagram Direct Messages integration using Meta Graph API with authentication and webhook handling
- **Production-Ready Backend**: All API endpoints functional for create, read, update, delete operations on social media integrations
- **Frontend Components**: FacebookMessengerIntegration and InstagramDirectIntegration components fully integrated into client dashboard
- **Unified Webhook System**: Backend webhook handlers process incoming messages from Facebook and Instagram with user profile fetching
- **Database Schema**: Extended socialMediaIntegrations table supports multiple platforms with proper configuration storage
- **Client Configuration**: Added social media integrations to client widget configuration "Canales" tab for easy setup
- **Template String Fixes**: Resolved all TypeScript compilation issues with template strings in backend API routes
- **Chatwoot Pattern Adoption**: Implemented integration following proven Chatwoot webhook architecture for reliability
- **Session ID Compatibility**: Fixed webhook data format to match web widget structure (sessionId, assistantId) for N8N compatibility
- **Cross-Platform Consistency**: Facebook Messenger and Instagram Direct now send identical data format as web widget to ensure AI processing works correctly
- **Automatic Webhook Configuration**: Backend handles all Facebook webhook setup automatically with dynamic verification tokens
- **Simplified Frontend**: Removed complex frontend webhook configuration, delegating all technical setup to backend for improved reliability
- **Connection Testing System**: Added real-time connection testing that sends actual messages through webhook to verify functionality before showing success
- **Partial Connection Handling**: Implemented UI for handling partial connections with retry options and clear error messaging for troubleshooting
- **Smart Connection Validation**: System now validates webhook functionality with test messages instead of just saving configuration
- **Facebook Messenger Issue Diagnosis**: Identified core problem - webhook receives messages correctly but cannot send responses due to Meta app permissions requiring App Review for production messaging capabilities
- **Diagnostic Tools**: Created comprehensive diagnostic and configuration guide pages to troubleshoot Facebook integration issues
- **Production Limitation**: Current Facebook integration works for receiving but requires Meta App Review approval for bidirectional messaging

### Chatwoot Integration Analysis (July 24, 2025)
- **Platform Evaluation**: Comprehensive analysis of Chatwoot open-source omnichannel platform for social media integration
- **Technical Assessment**: Evaluated Ruby on Rails architecture, webhook system, and multi-channel support capabilities
- **Integration Compatibility**: Assessed compatibility with existing ChatBridge system and potential migration strategies
- **WhatsApp Coexistence Support**: Identified that Chatwoot supports WhatsApp Business API with Embedded Signup feature
- **API Architecture Review**: Analyzed REST APIs, webhook events, and custom integration possibilities
- **Decision Framework**: Provided detailed comparison of benefits vs implementation complexity for ChatBridge system

### META WhatsApp Business API Coexistence Integration (July 24, 2025)
- **Facebook SDK Integration**: Complete Facebook JavaScript SDK v23.0 integration with App ID 975392781099237
- **Embedded Signup Flow**: Real Facebook Login integration for WhatsApp Business API authorization with proper permissions
- **Official Business API**: Full pivot from Evolution API to META's official WhatsApp Business API with Coexistence support
- **Dual Integration Support**: System supports both Evolution API and WhatsApp Business API simultaneously for migration flexibility
- **Meta API Processing**: Backend processes Facebook auth tokens and integrates with Meta Graph API for business account setup
- **Client Dashboard Integration**: WhatsApp Coexistence component fully integrated into client channel configuration panel
- **Real Authentication**: Uses actual Facebook OAuth flow instead of mock data for authentic Meta Business Manager connection
- **Database Schema Extension**: Extended evolutionWhatsappInstances to support both API types with proper type discrimination
- **Production Ready**: Complete API endpoints for setup, status checking, and message sending via WhatsApp Business API
- **Error Handling**: Comprehensive error management for Facebook SDK loading, authentication failures, and Meta API responses

### Legacy WhatsApp Evolution API Integration (July 23, 2025)
- **Maintained Compatibility**: Evolution API integration preserved for existing clients during migration period
- **QR Code Functionality**: Real-time QR code generation and refresh for WhatsApp connection via webhook events
- **Webhook Integration**: Complete webhook system for processing incoming WhatsApp messages via Evolution API
- **Human Takeover**: WhatsApp conversations fully integrated with existing human control system
- **Real-time Updates**: Live dashboard updates for WhatsApp conversations with proper WebSocket broadcasting

### Navigation and Error Resolution (July 23, 2025)
- **Fixed Navigation Route**: Corrected assistant-config.tsx navigation to use proper client routes (/client/:clientId/widget/:id/configure)
- **SelectItem Error Resolution**: Fixed Radix UI SelectItem error by changing empty string value to "no-assistants" for disabled option
- **Agency Widget Access**: Navigation from assistant configuration now properly routes to agency view with full permissions
- **Component Debugging**: Added comprehensive debugging logs to identify and resolve rendering issues
- **Route Configuration**: Confirmed App.tsx routes properly handle both agency and client widget access patterns
- **Error Handling**: Enhanced error handling for missing client ID scenarios with proper fallback UI

### Client Widget Configuration with Social Media Integration (July 23, 2025)
- **Client Widget Configuration Component**: Created dedicated client-widget-config.tsx component for client-specific widget management
- **Social Media Integration Tab**: Added "Canales" tab with Facebook Messenger, Instagram Direct, and WhatsApp Business integration placeholders
- **Dual Access Support**: Component works for both agency view (/client/:clientId/widget/:assistantId) and direct client access (/client-widget/:assistantId)
- **Enhanced Navigation**: Updated client-assistants page with proper routing to widget configuration via "Widget" button
- **Layout Integration**: Properly integrated ClientSidebar for direct client access with flex layout structure
- **TypeScript Compliance**: Fixed all TypeScript errors and ensured proper type safety
- **Loading States**: Added proper loading and error states for better user experience
- **Future-Ready Interface**: Prepared interface for META social media platform integration with clear configuration requirements

### Multiple AI Messages Fix (July 22, 2025)
- **Humanized Response Threshold**: Increased minimum character threshold from 100 to 500 characters to prevent unnecessary message splitting
- **Widget Configuration Control**: Enhanced widget settings interface to clearly show when humanized responses are enabled/disabled
- **Single Message Default**: Modified system behavior to send single AI responses for most interactions, reserving message splitting for very long responses only
- **User Interface Clarity**: Updated widget configuration descriptions to specify the 500-character threshold for humanized response activation
- **Webhook Processing Fix**: Resolved issue where AI was sending multiple messages for single user interactions due to aggressive response splitting

### Complete AI vs Human Control Logic Separation (July 22, 2025)
- **AI Response Humanization**: Restored proper humanized response splitting for AI-controlled conversations using widget configuration
- **Control-Specific Rules**: Implemented separate processing logic for human vs AI control scenarios to prevent rule conflicts
- **Widget Configuration Integration**: AI processing now properly reads widget settings for humanized responses, delays, and message splitting
- **Human Control Bypass**: When human agent controls conversation, all AI-specific features (buffer, humanization) are completely bypassed
- **Dashboard Panel Updates**: Fixed React state updates for conversation details panel with forced re-rendering keys
- **Message Broadcasting**: Enhanced WebSocket broadcasting with improved logging for debugging message delivery issues
- **Buffer Logic Separation**: Message buffer rules now only apply during AI control, completely disabled during human control

### Human Takeover Message Delivery Fix (July 22, 2025)
- **Instant Message Broadcasting**: Fixed 15-second delay in user messages by implementing immediate WebSocket broadcasting from `/api/webhook/conversation` endpoint
- **Real-time Dashboard Updates**: Enhanced message visibility in client dashboard by adding proper WebSocket broadcasting for all user messages
- **Human Control Detection**: Improved message routing logic to instantly recognize human-controlled conversations and skip AI processing
- **Duplicate Notification Prevention**: Implemented localStorage-based notification tracking to prevent duplicate takeover notifications after page reloads
- **Message Flow Optimization**: Streamlined message processing to ensure immediate delivery to dashboard while maintaining proper AI/human control flow
- **Enhanced Error Handling**: Added comprehensive logging for message broadcasting to improve debugging and monitoring
- **WebSocket Debugging**: Added detailed logging to broadcastToConversation function to track message delivery
- **Dashboard Message Processing**: Enhanced client-conversations WebSocket handling with detailed logging for message updates

### Human Takeover System Implementation (July 22, 2025)
- **Real-time Human Control**: Implemented complete human takeover functionality allowing agents to manually control conversations
- **Dashboard Control Interface**: Added "Tomar Control" and "Liberar al AI" buttons in client dashboard for seamless conversation management
- **Human Chat Interface**: Built real-time chat interface for human agents to respond directly to users with live message input and send functionality
- **AI Context Restoration**: When human releases conversation, AI automatically receives full conversation history for seamless context continuation
- **Human Message Detection**: Widget automatically detects human-controlled conversations and shows notification instead of sending to AI webhook
- **WebSocket Integration**: Real-time message broadcasting between dashboard and widget for instant human responses
- **Database Status Tracking**: Extended conversation schema with human takeover status tracking and agent assignment
- **Visual Indicators**: Color-coded conversation status (orange for human control, green for AI active) with clear visual feedback
- **Message Styling**: Distinct styling for human messages (orange) vs AI messages (blue) vs user messages (blue) in conversation display
- **Conversation API Extensions**: Added `/takeover`, `/release`, `/send-message`, and `/status` endpoints for complete human control management

### N8N Real Conversation Extraction System (July 21, 2025)
- **N8N Integration Service**: Created comprehensive N8NService class to extract real conversation data directly from N8N workflow executions
- **Execution Data Processing**: System parses N8N execution logs to reconstruct authentic user-AI conversations with proper message threading
- **Webhook-to-Execution Mapping**: Extracts workflow IDs from webhook URLs to fetch corresponding execution history
- **Real Conversation Sync**: Added `/api/assistants/:id/sync-n8n-conversations` endpoint to pull genuine conversations from N8N platform
- **Authentic Data Extraction**: Processes actual N8N execution data including user inputs from Webhook nodes and AI responses from Agent nodes
- **Session Reconstruction**: Rebuilds complete conversation flows from fragmented execution data with proper chronological ordering
- **Database Integration**: Automatically syncs extracted N8N conversations into internal database for client dashboard display
- **Production Ready**: System designed to connect to real N8N API with authentication for live conversation extraction

## Recent Changes

### Client Dashboard System Implementation (July 21, 2025)
- **Complete Client Authentication**: Implemented secure client login system using `dashboardEmail` and `dashboardPassword` credentials
- **Client Dashboard Interface**: Created comprehensive dashboard showing conversation analytics, assistant status, and real-time statistics
- **Client Widget Management**: Built dedicated widget management interface allowing clients to configure their own chat widgets
- **Session Management**: Implemented browser-based session management with authentication verification
- **Real-time Data**: Client dashboard displays live conversation data, assistant performance metrics, and system status
- **Multi-assistant Support**: Dashboard shows statistics and management options for all client-associated assistants
- **Navigation Structure**: Created intuitive navigation between dashboard, widget management, and logout functionality
- **API Extensions**: Added client-specific endpoints for conversations, authentication, and assistant data retrieval
- **Security Implementation**: Secure credential verification with session-based access control
- **Spanish Localization**: Complete Spanish interface for client-facing components

### Client-Assistant Association Management Restructure (July 21, 2025)
- **Centralized Association Control**: Moved client-assistant association management from assistant configuration to client configuration page
- **Client Configuration Enhancement**: Added comprehensive assistant association section with visual cards showing associated and available assistants
- **Assistant Configuration Simplification**: Changed assistant configuration to display read-only client information instead of editable selection
- **Improved User Experience**: Assistant cards now clearly show which client they're associated with or "Sin cliente asignado" if unassociated
- **Backend API Extension**: Added `/api/agencies/:agencyId/assistants` endpoint to retrieve all assistants for association management
- **Association Mutations**: Implemented associate/disassociate assistant mutations with proper cache invalidation
- **Visual Feedback**: Added color-coded cards (green for associated, gray for available) with intuitive plus/minus action buttons
- **Data Integrity**: Association changes properly update all relevant caches and UI components

### Widget Configuration Workflow Restructure (July 20, 2025)
- **Access Control**: Removed widget configuration from sidebar menu to prevent user confusion
- **Assistant-Centric Flow**: Widget configuration now only accessible through assistant settings page
- **Webhook Dependency**: Widget configuration option only appears after successful webhook testing
- **Unified Configuration**: Fixed widget ID parsing issue (removed 'widget_' prefix causing NaN errors)
- **Route Optimization**: Eliminated standalone /widgets route while preserving /widget/:id/configure for direct access
- **Enhanced UX**: Added visual confirmation when webhook is verified before showing widget options
- **Smart Widget Handling**: System detects existing widgets and routes to configure mode, or creates new widget if none exists

### Multimedia Processing Integration (July 20, 2025)
- **OpenAI Integration**: Implemented complete multimedia processing using OpenAI GPT-4o for image analysis and Whisper for audio transcription
- **Backend AI Services**: Created comprehensive AI processing endpoints (`/api/multimedia/process-image`, `/api/multimedia/process-audio`, `/api/multimedia/process-document`)
- **Intelligent Content Processing**: All multimedia files are automatically analyzed and converted to text descriptions before being sent to N8N webhooks
- **Preview Mode Enhancement**: Added detailed analysis logs visible only in preview mode to demonstrate processing capabilities
- **Real Mode Optimization**: In production mode, users only see confirmation messages while processed content is sent directly to webhooks
- **File Type Detection**: Automatic routing of different file types to appropriate AI processing endpoints
- **Error Handling**: Comprehensive error handling for multimedia processing with user-friendly feedback messages
- **Message Buffer System**: Implemented intelligent message buffering that groups consecutive user messages before sending to webhooks
- **Context Preservation**: Messages are buffered for 5 seconds (configurable) to capture complete conversations instead of fragmented messages
- **Multimedia Integration**: Audio transcriptions and image analyses are automatically included in conversation context
- **Visual Feedback**: Added buffer indicator in preview mode showing message count and countdown timer
- **Smart Cleanup**: Temporary message buffer is automatically cleared after sending to optimize memory usage

### Widget Functionality Enhancement (July 19, 2025)
- **Configuration Persistence Fix**: Fixed widget configuration saving to properly store all settings including audio/file upload options
- **Spanish Localization**: Changed placeholder text from "Send a message..." to "Envía un mensaje..." for Spanish interface
- **Enhanced Widget Controls**: Added minimize and close buttons to widget header with proper tooltips
- **Minimized Widget State**: Implemented customizable minimized widget icon with configurable assistant icon/logo display
- **Audio Recording Feature**: Added functional microphone button with browser MediaRecorder API integration
- **File Upload Feature**: Added functional file attachment with drag-and-drop support and file validation
- **Preview Mode Enhancement**: Added toggle between expanded and minimized widget preview states
- **Widget Icon Configuration**: Enhanced icon customization with both logo and assistant-specific icon options

### Widget Interface Refinement (July 18, 2025)
- **Improved Widget Preview**: Eliminated background preview card and positioned widget correctly in preview mode
- **Enhanced Header Layout**: Reduced header padding and optimized space distribution for better visibility
- **Fixed Webhook Integration**: Corrected message response handling to properly display AI responses from N8N webhook
- **Preview Mode Implementation**: Added `isPreview` prop to ChatWidget for better preview experience
- **Positioning Fix**: Widget now displays centered in preview without fixed positioning constraints

### Widget Management Unification (July 17, 2025)
- **Unified Widget Configuration**: Created a comprehensive `WidgetConfig` component that handles both creating new widgets and configuring existing ones
- **Route Implementation**: 
  - `/widget/:assistantId` for creating new widgets for specific assistants
  - `/widget/:id/configure` for editing existing widgets
- **Comprehensive Features**: 
  - Assistant association with dropdown selector showing client information
  - Tabbed interface with 4 sections: General, Theme, Settings, and Code
  - Real-time widget preview with live updates
  - Theme customization with predefined color schemes (blue, green, orange, purple)
  - Position and size configuration options
  - Welcome message customization
  - Automatic embed code generation with copy functionality
- **Integration**: Added widget configuration access from assistant configuration page
- **UI Components**: Added Tabs and Textarea components for enhanced interface
- **Backend Support**: Extended widget routes to support full CRUD operations

### Assistant Management Unification (July 17, 2025)
- **Unified Assistant Configuration**: Created a single `AssistantConfig` component that handles both adding new assistants and configuring existing ones
- **Route Consolidation**: 
  - `/add-assistant` now uses the unified `AssistantConfig` component for new assistant creation
  - `/assistant/:id/configure` uses the same component for editing existing assistants
- **Comprehensive Features**: 
  - Client association with dropdown selector
  - Assistant name and webhook URL configuration
  - Real-time webhook testing with customizable test messages
  - Logo upload functionality with preview
  - Active/inactive status toggle
  - Visual feedback for test results (success/error states)
- **Database Updates**: Added `logo` field to assistants table
- **Enhanced Testing**: Implemented real webhook testing that sends actual messages and displays responses
- **UI Improvements**: Updated assistant cards to display logos when available

### Client Management Unification (July 17, 2025)  
- **Unified Client Configuration**: Created a single `ClientConfig` component that handles both adding new clients and configuring existing ones
- **Route Consolidation**: 
  - `/add-client` now uses the unified `ClientConfig` component for new client creation
  - `/client/:id/settings` uses the same component for editing existing clients
- **Removed Duplicate Code**: Eliminated separate `add-client.tsx` and `configure-client.tsx` pages in favor of the unified solution
- **Enhanced UX**: The unified page automatically detects whether it's creating or editing based on URL parameters
- **Features**: 
  - New client creation with password generation
  - Existing client editing with assistant management
  - Consistent form validation and error handling
  - Proper navigation and breadcrumbs

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack Query (React Query) for server state
- **Styling**: Tailwind CSS with shadcn/ui components
- **Build Tool**: Vite
- **UI Components**: Radix UI primitives with custom theming

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **Language**: TypeScript with ESM modules
- **Database**: PostgreSQL with Drizzle ORM
- **Database Provider**: Neon Database (@neondatabase/serverless)
- **Real-time**: WebSocket server for live chat functionality
- **Development**: TSX for TypeScript execution

### Project Structure
```
├── client/          # React frontend
│   ├── src/
│   │   ├── components/  # UI components
│   │   ├── pages/       # Route components
│   │   ├── hooks/       # Custom React hooks
│   │   └── lib/         # Utilities and configurations
├── server/          # Express backend
│   ├── index.ts     # Main server file
│   ├── routes.ts    # API routes
│   ├── db.ts        # Database connection
│   └── storage.ts   # Data access layer
├── shared/          # Shared types and schemas
│   └── schema.ts    # Database schema and validation
└── migrations/      # Database migrations
```

## Key Components

### Database Schema
The application uses a hierarchical structure:
- **Agencies**: Top-level organizations
- **Clients**: Customers of agencies
- **Assistants**: AI chatbots for specific clients
- **Widgets**: Embeddable chat interfaces
- **Conversations**: Chat sessions between users and assistants
- **Messages**: Individual chat messages

### Authentication & Authorization
- Currently implements basic user management with username-based lookup
- Database storage for user sessions
- Future expansion planned for full authentication system

### Real-time Communication
- WebSocket server integrated with HTTP server
- Live message delivery between users and assistants
- Human takeover notifications
- Connection management with conversation-specific channels

### Widget System
- Customizable chat widgets with themes, positioning, and sizing
- Embed code generation for client websites
- Live preview functionality
- Theme options: blue, green, orange, purple
- Position options: bottom-right, bottom-left
- Size options: small, medium, large

## Data Flow

1. **Agency Management**: Agencies create accounts and manage multiple clients
2. **Client Onboarding**: Clients are added with domain and contact information
3. **Assistant Creation**: AI assistants are configured for each client with N8N webhook integration
4. **Widget Configuration**: Customizable chat widgets are built and embedded on client sites
5. **Conversation Handling**: Real-time chat with AI responses and human takeover capabilities
6. **Message Processing**: Messages flow through WebSocket connections with database persistence

## External Dependencies

### Core Dependencies
- **@neondatabase/serverless**: PostgreSQL database connectivity
- **drizzle-orm**: Type-safe database ORM
- **@tanstack/react-query**: Server state management
- **@radix-ui/***: Headless UI components
- **ws**: WebSocket server implementation

### Development Tools
- **vite**: Frontend build tool and dev server
- **tsx**: TypeScript execution for development
- **esbuild**: Production build bundling
- **tailwindcss**: Utility-first CSS framework

### Integration Features
- **N8N Webhook Integration**: External automation workflow triggers
- **Embed Code Generation**: JavaScript snippet creation for client websites
- **Real-time Messaging**: WebSocket-based live chat functionality

## Deployment Strategy

### Development
- Vite dev server for frontend with HMR
- TSX for backend development with auto-restart
- Integrated development experience with proxy setup

### Production Build
- Vite builds static frontend assets to `dist/public`
- ESBuild bundles backend code to `dist/index.js`
- Single server serves both API and static assets

### Database
- PostgreSQL database with Drizzle migrations
- Schema managed through `drizzle-kit` CLI
- Connection pooling with Neon serverless driver

### Environment Requirements
- `DATABASE_URL`: PostgreSQL connection string
- Node.js environment with ESM support
- WebSocket-compatible hosting environment

The application is designed for deployment on platforms like Replit, Vercel, or similar Node.js hosting services with PostgreSQL database support.