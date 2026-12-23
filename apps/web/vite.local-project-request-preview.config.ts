import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/*
 * Standalone local preview build/serve configuration. This file is not
 * referenced by the production Vite config, production entry point or public
 * route graph: it exists only for the synthetic loopback preview.
 *
 * The preview origin must stay http://127.0.0.1:4510: the frozen local
 * handler accepts exactly that Origin (supabase/functions/tests/
 * project-request-local-server.ts). Build output is redirected into the
 * authorized evidence namespace (or the caller-provided directory) so the
 * repository scope stays exact.
 */
const PREVIEW_PORT = 4510;
const OUT_DIR =
  process.env.ATLAS_LOCAL_PREVIEW_OUT_DIR ??
  resolve(
    __dirname,
    '../../Project_Atlas_Team_Workspace/05_Evidence/ATLAS-FIRST-RELEASE-F3-LOCAL-PREVIEW-FORM-20261125-001/preview-build',
  );

export default defineConfig({
  root: resolve(__dirname, 'local-preview/project-request'),
  plugins: [react()],
  build: {
    outDir: OUT_DIR,
    emptyOutDir: true,
    reportCompressedSize: true,
  },
  server: {
    host: '127.0.0.1',
    port: PREVIEW_PORT,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: PREVIEW_PORT,
    strictPort: true,
  },
});
