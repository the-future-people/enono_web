import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // The server only accepts this port, so fail instead of moving to another.
  server: { port: 5173, strictPort: true },
});
