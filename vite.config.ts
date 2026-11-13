import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // .trycloudflare.com: cloudflared 임시 터널로 폰에서 HTTPS 접속할 때 Vite의 호스트 검사를 통과시킨다
  server: { host: true, port: 5173, allowedHosts: ['.trycloudflare.com'] },
  preview: { host: true, port: 4173, allowedHosts: ['.trycloudflare.com'] },
  build: { target: 'es2022' },
});
