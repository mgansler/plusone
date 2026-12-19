import { createHash } from 'node:crypto'

import { ForbiddenException, Logger, UnauthorizedException } from '@nestjs/common'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EnergyAuthService } from './energy-auth.service'

vi.mock('@simplewebauthn/server', () => ({
  generateRegistrationOptions: vi.fn(),
  generateAuthenticationOptions: vi.fn(),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}))

const origin = 'http://localhost:4225'
const bootstrapCode = 'one-time-bootstrap-code-that-is-long-enough'
class VerificationError extends Error {
  constructor(message: string) {
    super(message)
  }
}

type MockFunction = ReturnType<typeof vi.fn>
type MockPrisma = {
  energyAuthState: { findUnique: MockFunction; create: MockFunction; update: MockFunction }
  energyPasskey: {
    findMany: MockFunction
    findUnique: MockFunction
    create: MockFunction
    update: MockFunction
    deleteMany: MockFunction
  }
  energySession: { findUnique: MockFunction; create: MockFunction; delete: MockFunction; deleteMany: MockFunction }
  $transaction: MockFunction
}
type MockResponse = { cookie: MockFunction; clearCookie: MockFunction }

describe('EnergyAuthService', () => {
  let service: EnergyAuthService
  let prisma: MockPrisma
  let response: MockResponse

  beforeEach(() => {
    prisma = {
      energyAuthState: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn(), update: vi.fn() },
      energyPasskey: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        deleteMany: vi.fn(),
      },
      energySession: { findUnique: vi.fn(), create: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
      $transaction: vi.fn(async (callback: (transaction: typeof prisma) => Promise<unknown>) => callback(prisma)),
    }
    response = { cookie: vi.fn(), clearCookie: vi.fn() }
    const configValues: Record<string, unknown> = {
      ENERGY_BOOTSTRAP_CODE: bootstrapCode,
      NODE_ENV: 'development',
    }
    service = new EnergyAuthService(
      prisma as never,
      {
        get: (key: string) => configValues[key],
        getOrThrow: (key: string) => configValues[key],
      } as never,
    )
    vi.mocked(generateRegistrationOptions).mockResolvedValue({ challenge: 'registration-challenge' } as never)
    vi.mocked(generateAuthenticationOptions).mockResolvedValue({ challenge: 'login-challenge' } as never)
    vi.mocked(verifyRegistrationResponse).mockResolvedValue({
      verified: true,
      registrationInfo: {
        credential: { id: 'credential-id', publicKey: new Uint8Array([1, 2]), counter: 0, transports: ['internal'] },
        credentialDeviceType: 'singleDevice',
        credentialBackedUp: false,
        userVerified: true,
      },
    } as never)
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue({
      verified: true,
      authenticationInfo: { newCounter: 2, userVerified: true },
    } as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('rejects bootstrap challenges from a different origin', async () => {
    await expect(
      service.startBootstrap(createRequest('https://attacker.example'), response as never, bootstrapCode),
    ).rejects.toBeInstanceOf(ForbiddenException)
    expect(generateRegistrationOptions).not.toHaveBeenCalled()
  })

  it('rejects an incorrect one-time bootstrap code', async () => {
    await expect(
      service.startBootstrap(createRequest(origin), response as never, 'wrong-bootstrap-code'),
    ).rejects.toBeInstanceOf(ForbiddenException)
    expect(generateRegistrationOptions).not.toHaveBeenCalled()
  })

  it('issues a registration challenge for the configured bootstrap code', async () => {
    await expect(service.startBootstrap(createRequest(origin), response as never, bootstrapCode)).resolves.toEqual({
      options: { challenge: 'registration-challenge' },
    })
    expect(generateRegistrationOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        rpID: 'localhost',
        authenticatorSelection: expect.objectContaining({ userVerification: 'required' }),
      }),
    )
    expect(response.cookie).toHaveBeenCalledWith(
      'energy_auth_flow',
      expect.any(String),
      expect.objectContaining({ httpOnly: true }),
    )
  })

  it('creates a hashed recovery code and a session after a verified first passkey', async () => {
    await service.startBootstrap(createRequest(origin), response as never, bootstrapCode)
    const flowToken = getCookieValue(response, 'energy_auth_flow')

    const result = await service.finishBootstrap(
      createRequest(origin, `energy_auth_flow=${flowToken}`),
      response as never,
      { id: 'credential-id' } as never,
    )

    expect(result.authenticated).toBe(true)
    expect(result.recoveryCode).toHaveLength(32)
    expect(prisma.energyAuthState.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: 'owner',
        recoveryCodeHash: expect.not.stringContaining(result.recoveryCode),
      }),
    })
    expect(verifyRegistrationResponse).toHaveBeenCalledWith(
      expect.objectContaining({ expectedChallenge: 'registration-challenge', expectedOrigin: origin }),
    )
    expect(response.cookie).toHaveBeenCalledWith(
      'energy_session',
      expect.any(String),
      expect.objectContaining({ httpOnly: true }),
    )
  })

  it('verifies a login assertion and advances the passkey signature counter', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    prisma.energyAuthState.findUnique.mockResolvedValue({ userHandle: 'dXNlci1oYW5kbGU' })
    prisma.energyPasskey.findMany.mockResolvedValue([{ credentialId: 'credential-id', transports: '["internal"]' }])
    prisma.energyPasskey.findUnique.mockResolvedValue({
      credentialId: 'credential-id',
      publicKey: new Uint8Array([1, 2]),
      counter: 1,
      transports: '["internal"]',
    })

    await service.startLogin(createRequest(origin), response as never)
    const flowToken = getCookieValue(response, 'energy_auth_flow')
    await service.finishLogin(
      createRequest(origin, `energy_auth_flow=${flowToken}`),
      response as never,
      { id: 'credential-id' } as never,
    )

    expect(verifyAuthenticationResponse).toHaveBeenCalledWith(
      expect.objectContaining({ expectedChallenge: 'login-challenge', requireUserVerification: true }),
    )
    expect(prisma.energyPasskey.update).toHaveBeenCalledWith({
      where: { credentialId: 'credential-id' },
      data: expect.objectContaining({ counter: 2 }),
    })
    expect(prisma.energySession.create).toHaveBeenCalledOnce()
    expect(logSpy).toHaveBeenCalledWith(JSON.stringify({ event: 'auth.login.succeeded' }))
    await expect(
      service.finishLogin(
        createRequest(origin, `energy_auth_flow=${flowToken}`),
        response as never,
        { id: 'credential-id' } as never,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException)
    expect(verifyAuthenticationResponse).toHaveBeenCalledOnce()
  })

  it('logs a missing login flow without exposing submitted credentials', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)

    await expect(
      service.finishLogin(createRequest(origin), response as never, { id: 'private-credential-id' } as never),
    ).rejects.toBeInstanceOf(UnauthorizedException)

    expect(logSpy).toHaveBeenCalledWith(JSON.stringify({ event: 'auth.login.rejected', reason: 'flow_cookie_missing' }))
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain('private-credential-id')
  })

  it('logs an unknown passkey without exposing the credential or flow token', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    prisma.energyAuthState.findUnique.mockResolvedValue({ userHandle: 'dXNlci1oYW5kbGU' })
    prisma.energyPasskey.findMany.mockResolvedValue([{ credentialId: 'private-credential-id', transports: '[]' }])
    prisma.energyPasskey.findUnique.mockResolvedValue(null)

    await service.startLogin(createRequest(origin), response as never)
    const flowToken = getCookieValue(response, 'energy_auth_flow')
    await expect(
      service.finishLogin(
        createRequest(origin, `energy_auth_flow=${flowToken}`),
        response as never,
        { id: 'private-credential-id' } as never,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException)

    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify({ event: 'auth.login.rejected', reason: 'credential_not_found' }),
    )
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain('private-credential-id')
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain(flowToken)
  })

  it('logs only the exception type when passkey verification throws', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    prisma.energyAuthState.findUnique.mockResolvedValue({ userHandle: 'dXNlci1oYW5kbGU' })
    prisma.energyPasskey.findMany.mockResolvedValue([{ credentialId: 'private-credential-id', transports: '[]' }])
    prisma.energyPasskey.findUnique.mockResolvedValue({
      credentialId: 'private-credential-id',
      publicKey: new Uint8Array([1, 2]),
      counter: 1,
      transports: '[]',
    })
    vi.mocked(verifyAuthenticationResponse).mockRejectedValue(new VerificationError('private verifier details'))

    await service.startLogin(createRequest(origin), response as never)
    const flowToken = getCookieValue(response, 'energy_auth_flow')
    await expect(
      service.finishLogin(
        createRequest(origin, `energy_auth_flow=${flowToken}`),
        response as never,
        { id: 'private-credential-id' } as never,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException)

    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'auth.login.rejected',
        reason: 'verification_exception',
        errorType: 'VerificationError',
      }),
    )
    const logged = JSON.stringify(logSpy.mock.calls)
    expect(logged).not.toContain('private verifier details')
    expect(logged).not.toContain('private-credential-id')
    expect(logged).not.toContain(flowToken)
  })

  it('rotates the recovery code and revokes sessions and old passkeys', async () => {
    const recoveryCode = 'previous-recovery-code-that-is-long-enough'
    const state = {
      userHandle: 'dXNlci1oYW5kbGU',
      recoveryCodeHash: createHash('sha256').update(recoveryCode).digest('hex'),
    }
    prisma.energyAuthState.findUnique.mockResolvedValue(state)

    await service.startRecovery(createRequest(origin), response as never, recoveryCode)
    const flowToken = getCookieValue(response, 'energy_auth_flow')
    const result = await service.finishRecovery(
      createRequest(origin, `energy_auth_flow=${flowToken}`),
      response as never,
      { id: 'replacement-credential' } as never,
    )

    expect(result.recoveryCode).toHaveLength(32)
    expect(prisma.energyPasskey.deleteMany).toHaveBeenCalledOnce()
    expect(prisma.energySession.deleteMany).toHaveBeenCalledOnce()
    expect(prisma.energyAuthState.update).toHaveBeenCalledWith({
      where: { id: 'owner' },
      data: { recoveryCodeHash: expect.any(String) },
    })
    expect(result.recoveryCode).not.toBe(recoveryCode)
  })

  it('rejects expired sessions and removes them from storage', async () => {
    const sessionToken = 's'.repeat(43)
    prisma.energySession.findUnique.mockResolvedValue({ expiresAt: new Date(Date.now() - 1) })

    await expect(service.isAuthenticatedRequest(createRequest(origin, `energy_session=${sessionToken}`))).resolves.toBe(
      false,
    )

    expect(prisma.energySession.deleteMany).toHaveBeenCalledWith({
      where: { tokenHash: expect.any(String) },
    })
  })
})

function createRequest(requestOrigin: string, cookie?: string) {
  const headers = { origin: requestOrigin, ...(cookie ? { cookie } : {}) }
  return {
    headers,
    get(name: string) {
      return headers[name.toLowerCase() as keyof typeof headers]
    },
  } as never
}

function getCookieValue(response: MockResponse, name: string): string {
  const call = response.cookie.mock.calls.find((args) => args[0] === name)
  return String(call?.[1] ?? '')
}
