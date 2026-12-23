# Supabase Local Foundation

This directory is local-only in M-001. It is not linked to a remote Supabase project and
contains no domain schema, production credentials, deployed function or real auth setup.

## Local commands

- `pnpm supabase:config:check` validates the pinned CLI and local service manifest.
- `pnpm supabase:start` starts the local stack when a Docker-compatible runtime is available.
- `pnpm supabase:status` reports local container state.
- `pnpm supabase:stop` stops the local stack.

## Migration dry-run

The dry-run requires a healthy Linux Docker daemon and the workspace-pinned Supabase CLI. Run:

```sh
pnpm migration:dry-run -- --evidence /absolute/path/migration-dry-run.json
ATLAS_MIGRATION_EVIDENCE=/absolute/path/migration-dry-run.json pnpm guard:migrations
```

The runner copies only the frozen config and current migrations into a unique OS temporary
workdir. It allocates free host ports, so occupied default Supabase ports do not prevent an
isolated run. It performs two local blank-database resets and records their exit codes and
zero-public-table checks. The JSON evidence also records repository identity, CLI/Docker
versions, the sorted migration SHA-256 manifest, local-only status, preservation of existing
containers, timestamps and scoped cleanup assertions. With no SQL and no evidence variable,
the guard remains `NOT_APPLICABLE`; supplied or required evidence is always validated.

Cleanup uses only the unique project ID and removes its containers, volumes and networks,
then removes the temporary workdir. Existing Docker projects are never stopped or removed.
A failed reset, invalid evidence or incomplete cleanup fails closed.

Do not run `supabase link`, `db push`, `migration up --linked`, `functions deploy`, remote
database commands, `supabase stop --all`, Docker prune, or broad container stop/removal.
The `migrations`, `functions/_shared` and `seed` directories remain empty until a later
approved task introduces governed content. This harness does not authorize SQL migrations,
F3, production readiness, deployment or release.
