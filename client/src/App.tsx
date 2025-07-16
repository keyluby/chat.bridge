import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import AgencyDashboard from "@/pages/agency-dashboard";
import ClientDashboard from "@/pages/client-dashboard";
import WidgetBuilder from "@/pages/widget-builder";

function Router() {
  return (
    <Switch>
      <Route path="/" component={AgencyDashboard} />
      <Route path="/agency/:agencyId" component={AgencyDashboard} />
      <Route path="/client/:clientId" component={ClientDashboard} />
      <Route path="/widget-builder/:assistantId?" component={WidgetBuilder} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
