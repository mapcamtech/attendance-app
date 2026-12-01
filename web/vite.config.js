import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const productionHost = 'attendance.mapcamtech.com';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: [productionHost],
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: [productionHost],
  },
});
