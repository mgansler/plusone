import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import type { ExecutorContext } from '@nx/devkit'

import type { ValidateExecutorSchema } from './schema'

/**
 * Prisma 8 has no separate validate command. Emitting the contract checks the schema and the config, so the contract
 * is emitted into a temporary directory, leaving the committed contract untouched.
 */
export default async function runExecutor(
  options: ValidateExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  if (!context.projectName) {
    return { success: false }
  }

  const configPath = resolve(context.projectsConfigurations.projects[context.projectName].root, options.config)
  const outputPath = await mkdtemp(join(tmpdir(), 'prisma-validate-'))
  const prismaValidate = spawn('yarn', [
    'prisma',
    'contract',
    'emit',
    '--output-path',
    outputPath,
    '--config',
    configPath,
  ])

  try {
    return await new Promise((resolve) => {
      prismaValidate.stdout.on('data', (data) => console.log(data.toString()))
      prismaValidate.stderr.on('data', (data) => console.error(data.toString()))

      prismaValidate.on('close', (code) => {
        resolve({ success: code === 0 })
      })
    })
  } finally {
    await rm(outputPath, { force: true, recursive: true })
  }
}
