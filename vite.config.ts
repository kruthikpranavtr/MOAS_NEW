import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

const shim = (name: string) => path.resolve(__dirname, 'browser/shims', name);
// For the public demo (VITE_BROWSER_MODE=true) the server is bundled too, with stand-ins for the Node modules it uses.
const browserServer = {
  express: shim('express.ts'), pg: shim('pg.ts'), crypto: shim('crypto.ts'), multer: shim('multer.ts'), dotenv: shim('dotenv.ts'),
  'cookie-parser': shim('pass.ts'), helmet: shim('pass.ts'), 'express-rate-limit': shim('pass.ts'),
  path: 'path-browserify',
};

export default defineConfig(() => {
  const inBrowser = Boolean(process.env.VITE_BROWSER_MODE);
  return {
    base: './',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        {find: '@', replacement: path.resolve(__dirname, '.')},
        ...(inBrowser
          ? [
              {find: /^.*\/ServerNotice\.tsx$/, replacement: path.resolve(__dirname, 'browser/DemoBar.tsx')},
              {find: /^fs\/promises$/, replacement: shim('fs-promises.ts')},
              {find: /^fs$/, replacement: shim('fs.ts')},
              ...Object.entries(browserServer).map(([name, replacement]) => ({find: new RegExp(`^${name}$`), replacement})),
            ]
          : []),
      ].map((a) => (a.find === '@' ? {...a, find: /^@(?=\/)/} : a)),
    },
    // Vite empties process.env by default, but the bundled server reads its settings from it
    ...(inBrowser ? {define: {'process.env': 'globalThis.process.env'}} : {}),
    worker: {format: 'es' as const},
    optimizeDeps: {exclude: ['@electric-sql/pglite']},
    build: {target: 'es2022'},
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
