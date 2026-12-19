import { describe, expect, it } from 'vitest'

import { configSchema, ENERGY_WEBAUTHN_ORIGIN, getWebAuthnSettings } from './config'

describe('energy backend config', () => {
  it('applies defaults and parses environment variable types', () => {
    expect(configSchema.parse({ ENERGY_SYNC_DEV_BYPASS: 'true', PORT: '3123' })).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3123,
      ENERGY_DATABASE_URL: 'file:./tmp/energy.db',
      ENERGY_SYNC_DEV_BYPASS: true,
      ENERGY_BACKUP_MAX: 7,
    })
  })

  it('treats an empty bootstrap code as unset but rejects short codes', () => {
    expect(configSchema.parse({ ENERGY_BOOTSTRAP_CODE: '' }).ENERGY_BOOTSTRAP_CODE).toBeUndefined()
    expect(() => configSchema.parse({ ENERGY_BOOTSTRAP_CODE: 'too-short' })).toThrow()
  })

  it('rejects invalid ports and non-SQLite database URLs', () => {
    expect(() => configSchema.parse({ PORT: '0' })).toThrow()
    expect(() => configSchema.parse({ ENERGY_DATABASE_URL: 'postgres://localhost/energy' })).toThrow()
  })

  it('requires a valid HTTPS WebAuthn origin in production and derives the RP ID from its hostname', () => {
    expect(() => configSchema.parse({ NODE_ENV: 'production' })).toThrow()
    expect(() =>
      configSchema.parse({
        NODE_ENV: 'production',
        [ENERGY_WEBAUTHN_ORIGIN]: 'http://energy.example.test',
      }),
    ).toThrow()

    const config = configSchema.parse({
      NODE_ENV: 'production',
      [ENERGY_WEBAUTHN_ORIGIN]: 'https://energy.example.test',
      ENERGY_WEBAUTHN_RP_ID: 'attacker.example',
    })

    expect(getWebAuthnSettings(config.NODE_ENV, config[ENERGY_WEBAUTHN_ORIGIN])).toEqual({
      origin: 'https://energy.example.test',
      rpID: 'energy.example.test',
      secureCookies: true,
    })
  })

  it('uses localhost WebAuthn settings outside production', () => {
    expect(getWebAuthnSettings('development', undefined)).toEqual({
      origin: 'http://localhost:4225',
      rpID: 'localhost',
      secureCookies: false,
    })
  })
})
