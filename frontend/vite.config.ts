import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The API runs on :8000 (docker compose up). Same-origin /api keeps the SameSite=Strict cookies working.
    proxy: { "/api": "http://localhost:8000" },
  },
  test: { environment: "node" },
});
