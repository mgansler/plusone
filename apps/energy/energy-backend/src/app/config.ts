import { z } from 'zod'

export const ENERGY_NODE_ENV = 'NODE_ENV'
export const ENERGY_PORT = 'PORT'
export const ENERGY_DATABASE_URL = 'ENERGY_DATABASE_URL'
export const ENERGY_WEBAUTHN_ORIGIN = 'ENERGY_WEBAUTHN_ORIGIN'
export const ENERGY_BOOTSTRAP_CODE = 'ENERGY_BOOTSTRAP_CODE'
export const ENERGY_SYNC_DEV_BYPASS = 'ENERGY_SYNC_DEV_BYPASS'
export const ENERGY_BACKUP_DIR = 'ENERGY_BACKUP_DIR'
export const ENERGY_BACKUP_MAX = 'ENERGY_BACKUP_MAX'

const ENERGY_DEVELOPMENT_ORIGIN = 'http://localhost:4225'

export const configSchema = z
  .object({
    [ENERGY_NODE_ENV]: z.enum(['development', 'production', 'test']).default('development'),
    [ENERGY_PORT]: z.coerce.number().int().min(1).max(65_535).default(3105),
    [ENERGY_DATABASE_URL]: z.string().startsWith('file:').default('file:./tmp/energy.db'),
    [ENERGY_WEBAUTHN_ORIGIN]: z.string().url().optional(),
    [ENERGY_BOOTSTRAP_CODE]: z.preprocess((value) => (value === '' ? undefined : value), z.string().min(32).optional()),
    [ENERGY_SYNC_DEV_BYPASS]: z.stringbool().default(false),
    [ENERGY_BACKUP_DIR]: z.string().min(1).optional(),
    [ENERGY_BACKUP_MAX]: z.coerce.number().int().positive().default(7),
  })
  .superRefine((config, context) => {
    const origin = config[ENERGY_WEBAUTHN_ORIGIN]
    if (!origin) {
      if (config[ENERGY_NODE_ENV] === 'production') {
        context.addIssue({ code: 'custom', message: `${ENERGY_WEBAUTHN_ORIGIN} is required in production` })
      }
      return
    }

    const parsedOrigin = new URL(origin)
    if (
      parsedOrigin.origin !== origin ||
      (config[ENERGY_NODE_ENV] === 'production' && parsedOrigin.protocol !== 'https:')
    ) {
      context.addIssue({ code: 'custom', message: `${ENERGY_WEBAUTHN_ORIGIN} must be a valid origin` })
    }
  })

export type ValidatedConfig = z.infer<typeof configSchema>

export function getWebAuthnSettings(
  nodeEnv: ValidatedConfig[typeof ENERGY_NODE_ENV],
  configuredOrigin?: ValidatedConfig[typeof ENERGY_WEBAUTHN_ORIGIN],
) {
  const secureCookies = nodeEnv === 'production'
  const origin = secureCookies ? configuredOrigin : (configuredOrigin ?? ENERGY_DEVELOPMENT_ORIGIN)

  if (!origin) {
    throw new Error(`${ENERGY_WEBAUTHN_ORIGIN} is required in production`)
  }

  return { origin, rpID: new URL(origin).hostname, secureCookies }
}
