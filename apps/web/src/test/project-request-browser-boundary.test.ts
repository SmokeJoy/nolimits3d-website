import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';
import { build } from 'vite';

interface MemoryChunk {
  readonly type: string;
  readonly code?: string;
  readonly imports?: readonly string[];
  readonly dynamicImports?: readonly string[];
  readonly modules?: Record<string, unknown>;
  readonly isEntry?: boolean;
}

interface MemoryBuildOutput {
  readonly output: readonly MemoryChunk[];
}

const FORBIDDEN_RUNTIME_PATTERNS = [
  /\bDeno\b/u,
  /\bprocess\b/u,
  /\bBuffer\b/u,
  /\bfetch\s*\(/u,
  /\bXMLHttpRequest\b/u,
  /\blocalStorage\b/u,
  /\bsessionStorage\b/u,
  /\bindexedDB\b/u,
  /\bwindow\b/u,
  /\bdocument\b/u,
  /\bnavigator\b/u,
  /\brequire\s*\(/u,
  /\beval\s*\(/u,
  /\bFunction\s*\(/u,
  /node:/u,
] as const;

describe('project request browser runtime boundary', () => {
  it('bundles the contract for a browser in memory and inspects its transitive imports', async () => {
    const repositoryRoot = resolve(process.cwd(), '../..');
    const contractPath = resolve(
      repositoryRoot,
      'supabase/functions/_shared/project-request-contract.ts',
    );

    const result = (await build({
      configFile: false,
      root: repositoryRoot,
      logLevel: 'silent',
      build: {
        write: false,
        emptyOutDir: false,
        target: 'es2022',
        minify: false,
        sourcemap: false,
        reportCompressedSize: false,
        lib: {
          entry: contractPath,
          formats: ['es'],
          fileName: 'project-request-contract',
        },
      },
    })) as MemoryBuildOutput | MemoryBuildOutput[];

    const outputs = Array.isArray(result) ? result : [result];
    const chunks = outputs.flatMap((output) =>
      output.output.filter((item) => item.type === 'chunk' && item.isEntry),
    );
    expect(chunks).toHaveLength(1);

    const chunk = chunks[0]!;
    const moduleIds = Object.keys(chunk.modules ?? {});
    expect(moduleIds).toHaveLength(1);
    expect(moduleIds[0]!.replaceAll('\\', '/')).toMatch(
      /\/supabase\/functions\/_shared\/project-request-contract\.ts$/u,
    );
    expect(chunk.imports ?? []).toEqual([]);
    expect(chunk.dynamicImports ?? []).toEqual([]);

    const code = chunk.code ?? '';
    expect(code).toContain('validateProjectRequest');
    expect(code).toContain('canonicalizeProjectRequest');
    for (const pattern of FORBIDDEN_RUNTIME_PATTERNS) {
      expect(code, `Forbidden browser-bundle runtime token: ${pattern.source}`).not.toMatch(
        pattern,
      );
    }
  }, 20000);
});
