import { UnauthorizedException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import { EnergySyncAccessGuard } from './energy-sync-access.guard'

function createContext(request: Record<string, unknown>) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as never
}

function createConfig(nodeEnv: string, syncDevBypass: boolean) {
  const configValues: Record<string, string | boolean> = {
    NODE_ENV: nodeEnv,
    ENERGY_SYNC_DEV_BYPASS: syncDevBypass,
  }
  return {
    get: (key: string) => configValues[key],
    getOrThrow: (key: string) => configValues[key],
  }
}

describe('EnergySyncAccessGuard', () => {
  it('rejects unauthenticated production requests even if the development bypass is set', () => {
    const guard = new EnergySyncAccessGuard(
      { isAuthenticatedRequest: vi.fn().mockResolvedValue(false) } as never,
      createConfig('production', true) as never,
    )

    return expect(guard.canActivate(createContext({}))).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('allows a request with a valid session from the configured origin', async () => {
    const authService = {
      isAuthenticatedRequest: vi.fn().mockResolvedValue(true),
      assertRequestOrigin: vi.fn(),
    }
    const guard = new EnergySyncAccessGuard(authService as never, createConfig('production', false) as never)

    await expect(guard.canActivate(createContext({ headers: { cookie: 'energy_session=valid' } }))).resolves.toBe(true)
    expect(authService.assertRequestOrigin).toHaveBeenCalled()
  })

  it('allows only an explicitly enabled non-production bypass', async () => {
    const authService = { isAuthenticatedRequest: vi.fn().mockResolvedValue(false) }
    await expect(
      new EnergySyncAccessGuard(authService as never, createConfig('development', true) as never).canActivate(
        createContext({}),
      ),
    ).resolves.toBe(true)
  })
})
