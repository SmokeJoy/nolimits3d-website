import { createProjectRequestLocalHandler } from '../_shared/project-request-local-handler.ts';

export const PROJECT_REQUEST_LOCAL_TEST_HOST = '127.0.0.1';
export const PROJECT_REQUEST_LOCAL_TEST_PORT = 4511;
export const PROJECT_REQUEST_LOCAL_TEST_ORIGIN = 'http://127.0.0.1:4510';
export const PROJECT_REQUEST_LOCAL_TEST_INSTANT = '2026-11-25T00:00:00.000Z';

if (import.meta.main) {
  const handler = createProjectRequestLocalHandler({
    origin: PROJECT_REQUEST_LOCAL_TEST_ORIGIN,
    evaluatedAt: PROJECT_REQUEST_LOCAL_TEST_INSTANT,
  });

  Deno.serve(
    {
      hostname: PROJECT_REQUEST_LOCAL_TEST_HOST,
      port: PROJECT_REQUEST_LOCAL_TEST_PORT,
      onListen: ({ hostname, port }) => {
        console.log(`Atlas local request handler listening on http://${hostname}:${port}`);
      },
    },
    handler,
  );
}
