import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/learn-japanese/',
  server: {
    allowedHosts: ['77a7e733-9aa6-458b-98a9-e7604fec28b5--5173.westus3.adcproxy.io']
  },
  plugins: [react()],
});
