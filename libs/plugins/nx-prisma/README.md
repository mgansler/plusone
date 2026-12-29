# Nx Plugin for prisma

This plugin helps with the usage of [Prisma](https://www.prisma.io) in a Nx workspace.

## How to use

Put this into `targets` of your `project.json`.

```json
{
  "prisma-format": {
    "executor": "@mgansler/nx-prisma:format"
  },
  "prisma-generate": {
    "executor": "@mgansler/nx-prisma:generate"
  }
}
```

Your Prisma schema should be located at `<sourceRoot>/schema.prisma` and the Prisma 8 config beside it.

Running `nx run <projectName>:prisma-generate` emits the runtime contract and TypeScript types under
`src/lib/contract`. These outputs are consumed by the application runtime and should be committed.

The generated types can be re-exported from `src/index.ts`:

```typescript
import type { Models } from './lib/contract/contract.d.js'
export type { Models }
```

## Executors

| Executor       | Prisma 8 command                                     | Use                                                                    |
| -------------- | ---------------------------------------------------- | ---------------------------------------------------------------------- |
| `generate`     | `contract emit`                                      | Emit the runtime contract and types into `src/lib/contract`            |
| `validate`     | `contract emit --output-path <tmp>`                  | Check schema and config without touching the committed contract        |
| `format`       | `contract format`                                    | Format `schema.prisma`                                                 |
| `migrate`      | `migration plan`                                     | Plan a migration for the changed contract                              |
| `deploy`       | `db migrate`                                         | Apply the migration plans to the development database                  |
| `push`         | `db update`                                          | Synchronize the development database without a migration (development) |
| `e2e-db-setup` | `contract emit`, `db migrate --no-advance-ref`, seed | Recreate an isolated SQLite database for end-to-end tests              |

## Options

`config`: Path to `prisma.config.ts`, relative to the project root. Default is `prisma.config.ts`.

`e2e-db-setup` takes `databaseFile` (relative to the project root, inside the workspace), and optionally `databaseUrlEnv`
(read from `prisma.config.ts` if omitted), `env`, `seedFile` and `seedTsConfig`. The database URL it passes to Prisma
and the seed is absolute, because Prisma 8 resolves a relative SQLite URL against the working directory.
