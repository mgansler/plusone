import { spawn } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

import type { ExecutorContext } from '@nx/devkit'
import type { Expression, Node } from 'typescript'
import {
  createSourceFile,
  isAsExpression,
  isCallExpression,
  isElementAccessExpression,
  isIdentifier,
  isNoSubstitutionTemplateLiteral,
  isParenthesizedExpression,
  isPropertyAssignment,
  isPropertyAccessExpression,
  isStringLiteral,
  isVariableDeclaration,
  NodeFlags,
  ScriptKind,
  ScriptTarget,
} from 'typescript'

import type { E2eDbSetupExecutorSchema } from './schema'

function getStringValue(node: Expression): string | undefined {
  if (isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) {
    return node.text
  }

  if (isAsExpression(node) || isParenthesizedExpression(node)) {
    return getStringValue(node.expression)
  }

  return undefined
}

function getDatabaseUrlEnv(config: string): string | undefined {
  const sourceFile = createSourceFile('prisma.config.ts', config, ScriptTarget.Latest, true, ScriptKind.TS)
  const constants = new Map<string, string>()

  function collectConstants(node: Node) {
    if (
      isVariableDeclaration(node) &&
      isIdentifier(node.name) &&
      node.initializer &&
      (node.parent.flags & NodeFlags.Const) !== 0
    ) {
      const value = getStringValue(node.initializer)
      if (value !== undefined) {
        constants.set(node.name.text, value)
      }
    }

    node.forEachChild(collectConstants)
  }

  collectConstants(sourceFile)

  function findProcessEnv(node: Node): string | undefined {
    if (
      isElementAccessExpression(node) &&
      isPropertyAccessExpression(node.expression) &&
      isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'process' &&
      node.expression.name.text === 'env' &&
      node.argumentExpression
    ) {
      const envName = getStringValue(node.argumentExpression)
      if (envName !== undefined) {
        return envName
      }
    }

    let result: string | undefined
    node.forEachChild((child) => {
      result ??= findProcessEnv(child)
    })
    return result
  }

  const processEnvName = findProcessEnv(sourceFile)
  if (processEnvName) {
    return processEnvName
  }

  function findDatabaseUrlEnv(node: Node): string | undefined {
    if (
      isPropertyAssignment(node) &&
      ((isIdentifier(node.name) && (node.name.text === 'url' || node.name.text === 'connection')) ||
        (isStringLiteral(node.name) && (node.name.text === 'url' || node.name.text === 'connection'))) &&
      isCallExpression(node.initializer) &&
      isIdentifier(node.initializer.expression) &&
      node.initializer.expression.text === 'env'
    ) {
      const [argument] = node.initializer.arguments
      if (argument) {
        const literal = getStringValue(argument)
        if (literal !== undefined) {
          return literal
        }

        if (isIdentifier(argument)) {
          return constants.get(argument.text)
        }
      }
    }

    let result: string | undefined
    node.forEachChild((child) => {
      result ??= findDatabaseUrlEnv(child)
    })
    return result
  }

  return findDatabaseUrlEnv(sourceFile)
}

function resolveWorkspacePath(path: string, projectRoot: string, workspaceRoot: string): string | null {
  if (isAbsolute(path)) {
    return null
  }

  const resolvedPath = resolve(projectRoot, path)
  const relativePath = relative(workspaceRoot, resolvedPath)

  if (relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    return null
  }

  return resolvedPath
}

function runCommand(args: Array<string>, cwd: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  return new Promise((resolveCommand) => {
    let settled = false
    const finish = (success: boolean) => {
      if (!settled) {
        settled = true
        resolveCommand(success)
      }
    }

    let childProcess
    try {
      childProcess = spawn('yarn', args, { cwd, env })
    } catch (error) {
      console.error('Error executing Prisma setup command:', error)
      finish(false)
      return
    }

    childProcess.stdout?.on('data', (data) => console.log(data.toString()))
    childProcess.stderr?.on('data', (data) => console.error(data.toString()))
    childProcess.once('error', (error) => {
      console.error('Error executing Prisma setup command:', error)
      finish(false)
    })
    childProcess.once('close', (code) => finish(code === 0))
  })
}

export default async function runExecutor(
  options: E2eDbSetupExecutorSchema,
  context: ExecutorContext,
): Promise<{ success: boolean }> {
  if (!context.projectName) {
    return { success: false }
  }

  const project = context.projectsConfigurations.projects[context.projectName]
  if (!project) {
    return { success: false }
  }

  const workspaceRoot = resolve(context.root)
  const projectRoot = resolve(workspaceRoot, project.root)
  const databasePath = resolveWorkspacePath(options.databaseFile, projectRoot, workspaceRoot)
  const seedPath = options.seedFile ? resolveWorkspacePath(options.seedFile, projectRoot, workspaceRoot) : undefined
  const seedTsConfigPath = options.seedTsConfig
    ? resolveWorkspacePath(options.seedTsConfig, projectRoot, workspaceRoot)
    : undefined

  if (!databasePath || seedPath === null || seedTsConfigPath === null) {
    console.error('Prisma setup paths must resolve inside the workspace.')
    return { success: false }
  }

  const configPath = resolve(dirname(databasePath), 'prisma.config.ts')
  let databaseUrlEnv = options.databaseUrlEnv?.trim()
  if (!databaseUrlEnv) {
    try {
      databaseUrlEnv = getDatabaseUrlEnv(await readFile(configPath, 'utf8'))
    } catch (error) {
      console.error('Error reading Prisma config:', error)
      return { success: false }
    }
  }

  if (!databaseUrlEnv) {
    console.error('A database URL environment variable must be configured.')
    return { success: false }
  }

  // Absolute, because Prisma 8 resolves a relative SQLite URL against the working directory, not against the config.
  const env = {
    ...process.env,
    ...options.env,
    [databaseUrlEnv]: `file:${databasePath}`,
  }
  if (seedTsConfigPath) {
    env.TS_NODE_PROJECT = seedTsConfigPath
  }

  try {
    await rm(databasePath, { force: true })
  } catch (error) {
    console.error('Error removing the existing database:', error)
    return { success: false }
  }

  if (!(await runCommand(['prisma', 'contract', 'emit', '--config', configPath], workspaceRoot, env))) {
    return { success: false }
  }

  if (
    !(await runCommand(['prisma', 'db', 'migrate', '--no-advance-ref', '--config', configPath], workspaceRoot, env))
  ) {
    return { success: false }
  }

  if (seedPath && !(await runCommand(['ts-node', '-r', 'tsconfig-paths/register', seedPath], workspaceRoot, env))) {
    return { success: false }
  }

  return { success: true }
}
