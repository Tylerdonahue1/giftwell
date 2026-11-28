export const dynamic = "force-dynamic";

const HTML = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>html,body{margin:0;height:100%;background:transparent}iframe{width:100%;height:100%;border:0;background:transparent}</style>
</head>
<body>
<script>
  const inner = document.createElement("iframe");
  inner.setAttribute("sandbox", "allow-scripts allow-forms allow-popups");
  inner.style.width = "100%";
  inner.style.height = "100%";
  inner.style.border = "none";
  document.body.appendChild(inner);
  let loaded = false;
  const ping = () => {
    if (loaded) return;
    parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/sandbox-proxy-ready", params: {} }, "*");
  };
  ping();
  const timer = setInterval(ping, 200);
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (event.source === parent) {
      if (data.method === "ui/notifications/sandbox-resource-ready") {
        loaded = true;
        clearInterval(timer);
        const params = data.params || {};
        if (typeof params.sandbox === "string") inner.setAttribute("sandbox", params.sandbox);
        if (typeof params.allow === "string") inner.setAttribute("allow", params.allow);
        if (typeof params.html === "string") inner.srcdoc = params.html;
        return;
      }
      inner.contentWindow && inner.contentWindow.postMessage(data, "*");
      return;
    }
    if (event.source === inner.contentWindow) parent.postMessage(data, "*");
  });
</script>
</body>
</html>`;

export function GET() {
  return new Response(HTML, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
