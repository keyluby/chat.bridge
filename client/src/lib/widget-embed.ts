import type { WidgetConfig } from "@shared/schema";

export function generateEmbedCode(assistantId: number, config: WidgetConfig): string {
  const embedId = crypto.randomUUID();
  const baseUrl = import.meta.env.VITE_API_URL || window.location.origin;
  
  return `<!-- ChatBridge Widget -->
<script>
(function() {
  var chatbridge = {
    assistantId: ${assistantId},
    config: ${JSON.stringify(config)},
    embedId: '${embedId}',
    baseUrl: '${baseUrl}'
  };
  
  var script = document.createElement('script');
  script.src = chatbridge.baseUrl + '/api/widget/' + chatbridge.assistantId + '/embed';
  script.async = true;
  document.head.appendChild(script);
})();
</script>
<!-- End ChatBridge Widget -->`;
}

export function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

export function downloadAsFile(content: string, filename: string): void {
  const element = document.createElement('a');
  const file = new Blob([content], { type: 'text/html' });
  element.href = URL.createObjectURL(file);
  element.download = filename;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
}
