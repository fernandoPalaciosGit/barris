/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { listaSinConexion } from './scripts/lista-sin-conexion.ts'
import { ENTRADA } from './src/entrada.ts'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'entrada',
      // La versión acompaña a los fallos que se apuntan. El commit lo pone Workers Builds.
      transformIndexHtml: (html) =>
        html
          .replace('<div id="root"></div>', () => `<div id="root">${ENTRADA}</div>`)
          .replace('</head>', () => `  <meta name="version" content="${(process.env.WORKERS_CI_COMMIT_SHA ?? 'local').slice(0, 7)}" />\n  </head>`),
    },
    listaSinConexion(),
  ],
  // El Worker corre aparte con `pnpm api`.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  // La política de seguridad no admite fuentes incrustadas en el CSS.
  build: { assetsInlineLimit: 0 },
  test: { environment: 'jsdom', setupFiles: './scripts/pruebas-en-castellano.ts' },
})
