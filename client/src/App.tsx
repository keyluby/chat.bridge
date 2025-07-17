
import { Route, Switch } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import AgencyDashboard from "@/pages/agency-dashboard";
import ClientDashboard from "@/pages/client-dashboard";
import WidgetBuilder from "@/pages/widget-builder";
import AddClient from "@/pages/add-client";
import AddAssistant from "@/pages/add-assistant";
import ClientsPage from "@/pages/clients";
import AssistantsPage from "@/pages/assistants";
import WidgetsPage from "@/pages/widgets";
import SettingsPage from "@/pages/settings";
import ConfigureClient from "@/pages/configure-client";
import ConfigureAssistant from "@/pages/configure-assistant";
import NotFound from "@/pages/not-found";
import { queryClient } from "@/lib/queryClient";

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-background">
        <Switch>
          <Route path="/" component={AgencyDashboard} />
          <Route path="/clients" component={ClientsPage} />
          <Route path="/assistants" component={AssistantsPage} />
          <Route path="/widgets" component={WidgetsPage} />
          <Route path="/settings" component={SettingsPage} />
          <Route path="/client/:id" component={ClientDashboard} />
          <Route path="/client/:id/settings" component={ConfigureClient} />
          <Route path="/assistant/:id/configure" component={ConfigureAssistant} />
          <Route path="/widget-builder/:assistantId?" component={WidgetBuilder} />
          <Route path="/add-client" component={AddClient} />
          <Route path="/add-assistant" component={AddAssistant} />
          <Route component={NotFound} />
        </Switch>
        <Toaster />
      </div>
    </QueryClientProvider>
  );
}
