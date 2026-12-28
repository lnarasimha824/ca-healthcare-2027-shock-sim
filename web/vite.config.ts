import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/ca-healthcare-2027-shock-sim/',
  plugins: [react(), tailwindcss()],
  // The model and rules live one level up, shared with the CLI.
  server: { fs: { allow: ['..'] } },
  build: { chunkSizeWarningLimit: 800 },
});
