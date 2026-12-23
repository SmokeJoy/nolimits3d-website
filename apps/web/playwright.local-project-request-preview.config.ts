import { defineConfig, devices } from '@playwright/test';

const PREVIEW_PORT = 4510;
const HANDLER_PORT = 4511;
const TASK_EVIDENCE =
  '../../Project_Atlas_Team_Workspace/05_Evidence/ATLAS-FIRST-RELEASE-F3-LOCAL-PREVIEW-FORM-20261125-001';
const ARTIFACT_DIRECTORY =
  process.env.ATLAS_LOCAL_PREVIEW_ARTIFACT_DIR ?? `${TASK_EVIDENCE}/browser-artifacts`;
const BUILD_DIRECTORY = process.env.ATLAS_LOCAL_PREVIEW_OUT_DIR ?? `${TASK_EVIDENCE}/preview-build`;

export default defineConfig({
  testDir: './e2e-local',
  testMatch: '**/project-request-local-preview-form.pw.ts',
  outputDir: ARTIFACT_DIRECTORY,
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PREVIEW_PORT}`,
    // No bypassCSP: the standalone preview's own local-only CSP stays enforced.
    trace: 'on',
    screenshot: 'off',
    video: 'off',
  },
  webServer: [
    {
      command: `pnpm exec vite build --config vite.local-project-request-preview.config.ts && pnpm exec vite preview --config vite.local-project-request-preview.config.ts --host 127.0.0.1 --port ${PREVIEW_PORT} --strictPort`,
      url: `http://127.0.0.1:${PREVIEW_PORT}/`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        ATLAS_LOCAL_PREVIEW_OUT_DIR: BUILD_DIRECTORY,
      },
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
