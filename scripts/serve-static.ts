// Serves the static client build with an SPA fallback, the way a CDN or the
// Capacitor shell would. Usage: bun scripts/serve-static.ts [dir] [port]
import { join, normalize } from "node:path";

const root = normalize(process.argv[2] ?? "dist/client");
const port = Number(process.argv[3] ?? 4317);

Bun.serve({
  port,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    const path = normalize(join(root, decodeURIComponent(pathname)));
    if (path.startsWith(root)) {
      const file = Bun.file(path);
      if ((await file.exists()) && !pathname.endsWith("/")) return new Response(file);
    }
    return new Response(Bun.file(join(root, "index.html")), {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
});

console.log(`static ${root} on http://localhost:${port}`);
