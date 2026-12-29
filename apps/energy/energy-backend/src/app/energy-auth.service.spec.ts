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
type MockCollection = {
  where: MockFunction
  first: MockFunction
  all: MockFunction
  create: MockFunction
  updateFirst: MockFunction
  deleteAll: MockFunction
}
type MockPrisma = {
  orm: {
    EnergyAuthState: MockCollection
    EnergyPasskey: MockCollection
    EnergySession: MockCollection
  }
  db: { transaction: MockFunction }
}
type MockResponse = { cookie: MockFunction; clearCookie: MockFunction }

function createCollection(): MockCollection {
  const collection: MockCollection = {
    where: vi.fn(),
    first: vi.fn().mockResolvedValue(null),
    all: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
    updateFirst: vi.fn(),
    deleteAll: vi.fn(),
  }
  collection.where.mockReturnValue(collection)
  return collection
}

describe('EnergyAuthService', () => {
  let service: EnergyAuthService
  let prisma: MockPrisma
  let response: MockResponse

  beforeEach(() => {
    const orm = {
      EnergyAuthState: createCollection(),
      EnergyPasskey: createCollection(),
      EnergySession: createCollection(),
    }
    prisma = {
      orm,
      db: {
        transaction: vi.fn(async (callback: (transaction: { orm: typeof orm }) => Promise<unknown>) =>
          callback({ orm }),
        ),
      },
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
    expect(prisma.orm.EnergyAuthState.create).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'owner',
        recoveryCodeHash: expect.not.stringContaining(result.recoveryCode),
      }),
    )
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
    prisma.orm.EnergyAuthState.first.mockResolvedValue({ userHandle: 'dXNlci1oYW5kbGU' })
    prisma.orm.EnergyPasskey.all.mockResolvedValue([{ credentialId: 'credential-id', transports: '["internal"]' }])
    prisma.orm.EnergyPasskey.first.mockResolvedValue({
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
    expect(prisma.orm.EnergyPasskey.updateFirst).toHaveBeenCalledWith(expect.objectContaining({ counter: 2 }))
    expect(prisma.orm.EnergySession.create).toHaveBeenCalledOnce()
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
    prisma.orm.EnergyAuthState.first.mockResolvedValue({ userHandle: 'dXNlci1oYW5kbGU' })
    prisma.orm.EnergyPasskey.all.mockResolvedValue([{ credentialId: 'private-credential-id', transports: '[]' }])
    prisma.orm.EnergyPasskey.first.mockResolvedValue(null)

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
    prisma.orm.EnergyAuthState.first.mockResolvedValue({ userHandle: 'dXNlci1oYW5kbGU' })
    prisma.orm.EnergyPasskey.all.mockResolvedValue([{ credentialId: 'private-credential-id', transports: '[]' }])
    prisma.orm.EnergyPasskey.first.mockResolvedValue({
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
    prisma.orm.EnergyAuthState.first.mockResolvedValue(state)

    await service.startRecovery(createRequest(origin), response as never, recoveryCode)
    const flowToken = getCookieValue(response, 'energy_auth_flow')
    const result = await service.finishRecovery(
      createRequest(origin, `energy_auth_flow=${flowToken}`),
      response as never,
      { id: 'replacement-credential' } as never,
    )

    expect(result.recoveryCode).toHaveLength(32)
    expect(prisma.orm.EnergyPasskey.deleteAll).toHaveBeenCalledOnce()
    expect(prisma.orm.EnergySession.deleteAll).toHaveBeenCalledOnce()
    expect(prisma.orm.EnergyAuthState.updateFirst).toHaveBeenCalledWith({ recoveryCodeHash: expect.any(String) })
    expect(result.recoveryCode).not.toBe(recoveryCode)
  })

  it('rejects expired sessions and removes them from storage', async () => {
    const sessionToken = 's'.repeat(43)
    prisma.orm.EnergySession.first.mockResolvedValue({ expiresAt: new Date(Date.now() - 1) })

    await expect(service.isAuthenticatedRequest(createRequest(origin, `energy_session=${sessionToken}`))).resolves.toBe(
      false,
    )

    expect(prisma.orm.EnergySession.where).toHaveBeenCalledWith({ tokenHash: expect.any(String) })
    expect(prisma.orm.EnergySession.deleteAll).toHaveBeenCalledOnce()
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
