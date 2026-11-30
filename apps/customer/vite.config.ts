import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { dedupe: ["react", "react-dom", "lucide-react"] },
  server: {
    port: 5173, strictPort: true,
    // The API (backend/) runs on :4000; same-origin /api avoids CORS in development.
    proxy: {
      "/api": process.env.API_PROXY_TARGET ?? "http://localhost:4000",
      // The admin app's dev server (base /admin/), so both apps share one address like on Netlify.
      "/admin": { target: process.env.ADMIN_DEV_URL ?? "http://localhost:5174", ws: true },
    },
  },
});
