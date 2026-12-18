import { defineConfig } from 'vitest/config';
import basicSsl from '@vitejs/plugin-basic-ssl';

// The Quest Browser only exposes WebXR on secure origins. basicSsl generates a
// self-signed certificate so the dev server can be opened over HTTPS on the LAN.
// `npm run dev:http` (vite --mode http) skips it for desktop testing on http://localhost,
// which browsers already treat as a secure context.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'http' ? [] : [basicSsl()],
  server: {
    host: true, // listen on all interfaces so the Quest can reach it via Wi-Fi
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
}));
