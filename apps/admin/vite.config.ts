import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  // Served under /admin on the same site as the shop (see scripts/build-site.mjs).
  base: "/admin/",
  plugins: [react(), tailwindcss()],
  resolve: { dedupe: ["react", "react-dom", "lucide-react"] },
  server: {
    port: 5174, strictPort: true,
    // The API (backend) runs on :4000; same-origin /api avoids CORS in development.
    proxy: { "/api": process.env.API_PROXY_TARGET ?? "http://localhost:4000" },
  },
});
