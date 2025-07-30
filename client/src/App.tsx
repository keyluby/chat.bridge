import { Route, Switch } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import AgencyDashboard from "@/pages/agency-dashboard";
import ClientDashboard from "@/pages/client-dashboard";
import WidgetBuilder from "@/pages/widget-builder";
import ClientConfig from "@/pages/client-config";
import AssistantConfig from "@/pages/assistant-config";
import WidgetConfig from "@/pages/widget-config";
import WidgetDemo from "@/pages/widget-demo";
import ClientsPage from "@/pages/clients";
import AssistantsPage from "@/pages/assistants";
import SettingsPage from "@/pages/settings";
import AgencySettings from "@/pages/agency-settings";
import NotFound from "@/pages/not-found";
import ClientLogin from "@/pages/client-login";
import ClientWidgets from "@/pages/client-widgets";
import ClientConversations from "@/pages/client-conversations";
import ClientAssistants from "@/pages/client-assistants";
import ClientWidgetConfig from "@/pages/client-widget-config";
import TestFacebookIntegration from "@/pages/test-facebook-integration";
import FacebookMetaConfig from "@/pages/facebook-meta-config";
import FacebookDiagnostics from "@/pages/facebook-diagnostics";
import { queryClient } from "@/lib/queryClient";
import ConfigureAssistant from "@/pages/assistant-config";
import AssistantChannels from "@/pages/assistant-channels";
import WidgetDemo from "@/pages/widget-demo";

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-background">
        <Switch>
          <Route path="/" component={AgencyDashboard} />
          <Route path="/clients" component={ClientsPage} />
          <Route path="/assistants" component={AssistantsPage} />
          <Route path="/add-assistant" component={AssistantConfig} />

          <Route path="/settings" component={SettingsPage} />
          <Route path="/agency-settings" component={AgencySettings} />
          <Route path="/client-login" component={ClientLogin} />
          <Route path="/client-dashboard" component={ClientDashboard} />
          <Route path="/client-conversations" component={ClientConversations} />
          <Route path="/client-widgets" component={ClientWidgets} />
          <Route path="/client-assistants" component={ClientAssistants} />
          <Route path="/client/:id/dashboard" component={ClientDashboard} />
          <Route path="/client/:id/widgets" component={ClientWidgets} />
          <Route path="/client/:id/assistants" component={ClientAssistants} />
          <Route path="/add-client" component={ClientConfig} />
          <Route path="/client/:id" component={ClientConfig} />
          <Route path="/client/:id/settings" component={ClientConfig} />
          <Route path="/assistant/:id/configure" component={ConfigureAssistant} />
          <Route path="/assistant/:id/channels" component={AssistantChannels} />
          {/* <Route path="/widget-builder/:assistantId?" component={WidgetBuilder} /> */}
          <Route path="/widget/:id/configure" component={WidgetConfig} />
          <Route path="/client-widget/:assistantId" component={ClientWidgetConfig} />
          <Route path="/client-widget/:id/configure" component={ClientWidgetConfig} />
          <Route path="/client/:clientId/widget/:assistantId" component={ClientWidgetConfig} />
          <Route path="/client/:clientId/widget/:id/configure" component={ClientWidgetConfig} />
          <Route path="/widget-demo/:assistantId" component={WidgetDemo} />
          <Route path="/test-facebook" component={TestFacebookIntegration} />
          <Route path="/facebook-meta-config" component={FacebookMetaConfig} />
          <Route path="/facebook-diagnostics" component={FacebookDiagnostics} />
          <Route component={NotFound} />
        </Switch>
        <Toaster />
      </div>
    </QueryClientProvider>
  );
}