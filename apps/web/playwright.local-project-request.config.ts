import { defineConfig, devices } from '@playwright/test';

const PREVIEW_PORT = 4510;
const HANDLER_PORT = 4511;
const ARTIFACT_DIRECTORY =
  process.env.ATLAS_LOCAL_REQUEST_ARTIFACT_DIR ??
  '../../Project_Atlas_Team_Workspace/05_Evidence/ATLAS-FIRST-RELEASE-F3-LOCAL-REQUEST-E2E-20261125-001/browser-artifacts';

export default defineConfig({
  testDir: './e2e-local',
  testMatch: '**/*.pw.ts',
  outputDir: ARTIFACT_DIRECTORY,
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PREVIEW_PORT}`,
    // Local-only harness: the frozen production CSP remains connect-src 'self'.
    // Bypassing it in this isolated browser permits the synthetic loopback proof.
    bypassCSP: true,
    trace: 'on',
    screenshot: 'off',
    video: 'off',
  },
  webServer: [
    {
      command: `pnpm exec vite build && pnpm exec vite preview --host 127.0.0.1 --port ${PREVIEW_PORT} --strictPort`,
      url: `http://127.0.0.1:${PREVIEW_PORT}/realizza/richiedi-progetto`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: `deno run --no-remote --no-npm --no-lock --allow-net=127.0.0.1:${HANDLER_PORT} --config ../../supabase/functions/deno.json ../../supabase/functions/tests/project-request-local-server.ts`,
      url: `http://127.0.0.1:${HANDLER_PORT}/__atlas-local/project-requests`,
      reuseExistingServer: false,
      timeout: 30_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
