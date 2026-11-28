import { defineConfig } from "vite";
const headers = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

export default defineConfig({
  server: {
    cors: false,
    // Vite injects styles during development. The built client uses external CSS.
    headers: { ...headers, "Content-Security-Policy": headers["Content-Security-Policy"].replace("style-src 'self'", "style-src 'self' 'unsafe-inline'") },
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:5080", changeOrigin: false } },
  },
  preview: { headers, cors: false },
});
