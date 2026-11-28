import { CAROUSEL_URI, CHECKOUT_URI, OPTIONS_URI, STUDIO_URI, TRACKER_URI, widgetHtml } from "@/mcp/html";

const VIEWS: Record<string, string> = {
  [CAROUSEL_URI]: "carousel",
  [OPTIONS_URI]: "options",
  [STUDIO_URI]: "studio",
  [CHECKOUT_URI]: "checkout",
  [TRACKER_URI]: "tracker",
};

export function readLocalResource(uri: string) {
  const view = VIEWS[uri];
  if (!view) throw new Error(`Unknown gift card: ${uri}`);
  return {
    uri,
    mimeType: "text/html;profile=mcp-app",
    html: widgetHtml(view),
    meta: {},
  };
}
