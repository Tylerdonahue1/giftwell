export const CAROUSEL_URI = "ui://giftwell/carousel";
export const OPTIONS_URI = "ui://giftwell/options";
export const STUDIO_URI = "ui://giftwell/studio";
export const CHECKOUT_URI = "ui://giftwell/checkout";
export const TRACKER_URI = "ui://giftwell/tracker";

export function widgetHtml(view: string): string {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="stylesheet" href="/mcp/giftwell.css" />
  <title>Giftwell</title>
</head>
<body>
  <div id="root" data-view="${view}">Finding something that can arrive in time…</div>
  <script type="module">
    import { mount } from "/mcp/views.js";
    mount(${JSON.stringify(view)});
  </script>
</body>
</html>`;
}
