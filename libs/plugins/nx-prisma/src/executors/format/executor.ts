import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

import type { ExecutorContext } from '@nx/devkit'

import type { FormatExecutorSchema } from './schema'

export default async function runExecutor(
  options: FormatExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  if (!context.projectName) {
    return { success: false }
  }

  const configPath = resolve(context.projectsConfigurations.projects[context.projectName].root, options.config)
  const prismaFormat = spawn('yarn', ['prisma', 'contract', 'format', '--config', configPath])

  return new Promise((resolve) => {
    prismaFormat.stdout.on('data', (data) => console.log(data.toString()))
    prismaFormat.stderr.on('data', (data) => console.error(data.toString()))

    prismaFormat.on('close', (code) => {
      resolve({ success: code === 0 })
    })
  })
}
