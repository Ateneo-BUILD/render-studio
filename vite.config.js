import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// API/proxy server port (matches server.js dev port; 8540 reserved for render-studio)
const API_PORT = process.env.API_PORT || 8540;

export default defineConfig({
  plugins: [react()],
  server: {
    port: parseInt(process.env.PORT || '5173', 10),
    proxy: {
      // Forward API calls to the Node.js server
      '/api': {
        target: `http://localhost:${API_PORT}`,
        changeOrigin: true,
      },
      // Forward legacy app requests to the Node.js server
      // (Vite handles /@vite, /src, /node_modules, /@fs itself for HMR)
      '/apps': {
        target: `http://localhost:${API_PORT}`,
        changeOrigin: true,
      },
      '/comfyui': {
        target: `http://localhost:${API_PORT}`,
        changeOrigin: true,
      },
      '/auth': {
        target: `http://localhost:${API_PORT}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
