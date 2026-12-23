import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function staticLegalRoutesPlugin(): Plugin {
  const attachMiddleware = (
    middlewares: { use: (fn: (req: { url?: string }, res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }, next: () => void) => void) => void },
    rootDir: string
  ) => {
    middlewares.use((req, res, next) => {
      const rawUrl = req.url || '/';
      const pathname = rawUrl.split('?')[0];

      if (pathname === '/privacidade' || pathname === '/privacidade/') {
        req.url = '/privacidade.html';
      } else if (pathname === '/termos' || pathname === '/termos/') {
        req.url = '/termos.html';
      } else if (pathname === '/excluir-conta' || pathname === '/excluir-conta/') {
        req.url = '/excluir-conta.html';
      } else if (pathname === '/app-ads.txt') {
        const adsPath = path.join(rootDir, 'app-ads.txt');
        if (fs.existsSync(adsPath)) {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(fs.readFileSync(adsPath, 'utf-8'));
          return;
        }
      }
      next();
    });
  };

  return {
    name: 'xadrez-static-legal-routes',
    configureServer(server) {
      attachMiddleware(server.middlewares, path.resolve(process.cwd(), 'public'));
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares, path.resolve(process.cwd(), 'dist'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const paymentTarget = (
    env.VITE_PAYMENT_BACKEND_URL ||
    'https://xadrez-mundial-payments-780125929502.europe-west1.run.app'
  )
    .trim()
    .replace(/\/payments\/stripe\/webhook\/?$/i, '')
    .replace(/\/+$/, '');

  const basePath = (env.VITE_BASE_PATH || '/').trim() || '/';

  return {
    base: basePath,
    plugins: [staticLegalRoutesPlugin(), react(), tailwindcss()],
    server: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      proxy: {
        '/payments': {
          target: paymentTarget,
          changeOrigin: true,
          secure: true,
        },
        '/health': {
          target: paymentTarget,
          changeOrigin: true,
          secure: true,
        },
      },
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
    },
  };
});
