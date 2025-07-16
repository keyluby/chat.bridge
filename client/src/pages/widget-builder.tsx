import { useState } from "react";
import { useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { widgetConfigSchema, type WidgetConfig } from "@shared/schema";
import WidgetPreview from "@/components/widget-preview";
import { generateEmbedCode, copyToClipboard, downloadAsFile } from "@/lib/widget-embed";

export default function WidgetBuilder() {
  const { assistantId } = useParams();
  const { toast } = useToast();
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [embedCode, setEmbedCode] = useState<string>("");

  // Fetch all clients for selection
  const { data: clients = [] } = useQuery({
    queryKey: ['/api/agencies', 1, 'clients'], // Mock agency ID
    queryFn: async () => {
      const response = await fetch('/api/agencies/1/clients');
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    }
  });

  // Fetch existing widget if editing
  const { data: existingWidget } = useQuery({
    queryKey: ['/api/assistants', assistantId, 'widget'],
    queryFn: async () => {
      if (!assistantId) return null;
      const response = await fetch(`/api/assistants/${assistantId}/widget`);
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!assistantId
  });

  const form = useForm<WidgetConfig>({
    resolver: zodResolver(widgetConfigSchema),
    defaultValues: {
      theme: "blue",
      position: "bottom-right",
      size: "medium",
      welcomeMessage: "Hi! How can I help you today?",
    }
  });

  // Update form when existing widget loads
  useState(() => {
    if (existingWidget) {
      const config = existingWidget.configuration as WidgetConfig;
      form.reset(config);
    }
  });

  const createWidgetMutation = useMutation({
    mutationFn: async (data: { assistantId: number; configuration: WidgetConfig }) => {
      return apiRequest("POST", "/api/widgets", data);
    },
    onSuccess: () => {
      toast({ title: "Widget created successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/assistants', assistantId, 'widget'] });
    },
    onError: (error) => {
      toast({ 
        title: "Failed to create widget", 
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive" 
      });
    }
  });

  const updateWidgetMutation = useMutation({
    mutationFn: async (data: WidgetConfig) => {
      return apiRequest("PUT", `/api/widgets/${existingWidget?.id}`, data);
    },
    onSuccess: () => {
      toast({ title: "Widget updated successfully" });
      queryClient.invalidateQueries({ queryKey: ['/api/assistants', assistantId, 'widget'] });
    },
    onError: (error) => {
      toast({ 
        title: "Failed to update widget", 
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive" 
      });
    }
  });

  const handleGenerateCode = () => {
    const currentAssistantId = assistantId ? parseInt(assistantId) : selectedClientId;
    if (!currentAssistantId) {
      toast({ 
        title: "Please select a client first",
        variant: "destructive" 
      });
      return;
    }

    const config = form.getValues();
    const code = generateEmbedCode(currentAssistantId, config);
    setEmbedCode(code);
    
    toast({ title: "Embed code generated successfully" });
  };

  const handleCopyCode = async () => {
    if (!embedCode) return;
    
    try {
      await copyToClipboard(embedCode);
      toast({ title: "Code copied to clipboard" });
    } catch (error) {
      toast({ 
        title: "Failed to copy code",
        variant: "destructive" 
      });
    }
  };

  const handleDownloadCode = () => {
    if (!embedCode) return;
    
    downloadAsFile(embedCode, "chatbridge-widget.html");
    toast({ title: "Code downloaded successfully" });
  };

  const handleSaveTemplate = () => {
    const config = form.getValues();
    
    if (existingWidget) {
      updateWidgetMutation.mutate(config);
    } else if (assistantId) {
      createWidgetMutation.mutate({
        assistantId: parseInt(assistantId),
        configuration: config
      });
    } else {
      toast({ 
        title: "Please select a client first",
        variant: "destructive" 
      });
    }
  };

  const currentConfig = form.watch();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Link href="/">
                <Button variant="ghost" size="sm" className="text-gray-400 hover:text-gray-600 mr-4">
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>
              <h1 className="text-lg font-semibold text-gray-900">Widget Builder</h1>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Widget Customization Panel */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Widget Configuration</CardTitle>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <div className="space-y-6">
                    {!assistantId && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700 mb-2">Client Selection</Label>
                        <Select onValueChange={(value) => setSelectedClientId(parseInt(value))}>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a client..." />
                          </SelectTrigger>
                          <SelectContent>
                            {clients.map((client: any) => (
                              <SelectItem key={client.id} value={client.id.toString()}>
                                {client.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    
                    <FormField
                      control={form.control}
                      name="theme"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Widget Theme</FormLabel>
                          <FormControl>
                            <RadioGroup
                              onValueChange={field.onChange}
                              value={field.value}
                              className="grid grid-cols-4 gap-3"
                            >
                              {[
                                { value: "blue", color: "#1976D2", label: "Blue" },
                                { value: "green", color: "#00C853", label: "Green" },
                                { value: "orange", color: "#FF5722", label: "Orange" },
                                { value: "purple", color: "#9C27B0", label: "Purple" }
                              ].map((theme) => (
                                <div key={theme.value}>
                                  <RadioGroupItem
                                    value={theme.value}
                                    id={theme.value}
                                    className="peer sr-only"
                                  />
                                  <Label
                                    htmlFor={theme.value}
                                    className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-3 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                  >
                                    <div
                                      className="w-full h-6 rounded mb-2"
                                      style={{ backgroundColor: theme.color }}
                                    />
                                    <span className="text-xs">{theme.label}</span>
                                  </Label>
                                </div>
                              ))}
                            </RadioGroup>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="position"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Widget Position</FormLabel>
                          <FormControl>
                            <RadioGroup
                              onValueChange={field.onChange}
                              value={field.value}
                              className="grid grid-cols-2 gap-3"
                            >
                              <div>
                                <RadioGroupItem
                                  value="bottom-right"
                                  id="bottom-right"
                                  className="peer sr-only"
                                />
                                <Label
                                  htmlFor="bottom-right"
                                  className="flex items-center justify-center rounded-md border-2 border-muted bg-popover p-3 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                >
                                  Bottom Right
                                </Label>
                              </div>
                              <div>
                                <RadioGroupItem
                                  value="bottom-left"
                                  id="bottom-left"
                                  className="peer sr-only"
                                />
                                <Label
                                  htmlFor="bottom-left"
                                  className="flex items-center justify-center rounded-md border-2 border-muted bg-popover p-3 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                >
                                  Bottom Left
                                </Label>
                              </div>
                            </RadioGroup>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="welcomeMessage"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Welcome Message</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Hi! How can I help you today?"
                              className="resize-none"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="size"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Widget Size</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="small">Small (280x350)</SelectItem>
                              <SelectItem value="medium">Medium (320x400)</SelectItem>
                              <SelectItem value="large">Large (400x500)</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </Form>
              </CardContent>
            </Card>

            {embedCode && (
              <Card>
                <CardHeader>
                  <CardTitle>Embed Code</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="bg-gray-100 p-4 rounded-lg">
                      <code className="text-sm whitespace-pre-wrap break-all">
                        {embedCode}
                      </code>
                    </div>
                    <div className="flex space-x-2">
                      <Button onClick={handleCopyCode} variant="outline" className="flex-1">
                        <Copy className="mr-2 h-4 w-4" />
                        Copy Code
                      </Button>
                      <Button onClick={handleDownloadCode} variant="outline" className="flex-1">
                        <Download className="mr-2 h-4 w-4" />
                        Download
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
          
          {/* Widget Preview */}
          <WidgetPreview
            config={currentConfig}
            onGenerateCode={handleGenerateCode}
            onSaveTemplate={handleSaveTemplate}
          />
        </div>
      </div>
    </div>
  );
}
