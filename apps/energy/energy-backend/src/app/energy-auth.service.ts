import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
  VerifiedRegistrationResponse,
} from '@simplewebauthn/server'
import type { Request, Response } from 'express'

import { PrismaService, type Prisma } from '@plusone/energy-persistence'

import {
  ENERGY_BOOTSTRAP_CODE,
  ENERGY_NODE_ENV,
  ENERGY_WEBAUTHN_ORIGIN,
  getWebAuthnSettings,
  type ValidatedConfig,
} from './config'
import type { EnergyAuthStatusDto } from './energy-auth.dto'

const OWNER_ID = 'owner'
const SESSION_COOKIE = 'energy_session'
const FLOW_COOKIE = 'energy_auth_flow'
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000
const FLOW_LIFETIME_MS = 5 * 60 * 1000

type FlowPurpose = 'bootstrap' | 'recovery' | 'login'
type LoginRejectionReason =
  | 'auth_not_initialized'
  | 'passkey_not_registered'
  | 'credential_not_found'
  | 'flow_not_found'
  | 'flow_cookie_missing'
  | 'flow_expired'
  | 'flow_purpose_mismatch'
  | 'verification_exception'
  | 'verification_not_verified'
  | 'user_not_verified'

type PendingFlow = {
  challenge: string
  purpose: FlowPurpose
  userHandle: string
  expiresAt: number
  recoveryCodeHash?: string
}

type WebAuthnConfig = {
  origin: string
  rpID: string
  secureCookies: boolean
}

@Injectable()
export class EnergyAuthService {
  private readonly pendingFlows = new Map<string, PendingFlow>()
  private readonly logger = new Logger(EnergyAuthService.name)

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<ValidatedConfig, true>,
  ) {}

  async getStatus(request: Request): Promise<EnergyAuthStatusDto> {
    const state = await this.prisma.energyAuthState.findUnique({ where: { id: OWNER_ID } })

    return {
      configured:
        this.isWebAuthnConfigured() && (Boolean(state) || (this.config.get(ENERGY_BOOTSTRAP_CODE)?.length ?? 0) >= 32),
      initialized: Boolean(state),
      authenticated: await this.isAuthenticatedRequest(request),
    }
  }

  async startBootstrap(request: Request, response: Response, bootstrapCode: string) {
    const config = this.assertSameOrigin(request)
    const state = await this.prisma.energyAuthState.findUnique({ where: { id: OWNER_ID } })
    if (state) {
      throw new ConflictException('Die Ersteinrichtung wurde bereits abgeschlossen.')
    }

    const configuredCode = this.config.get(ENERGY_BOOTSTRAP_CODE) ?? ''
    if (configuredCode.length < 32 || !secureStringEquals(configuredCode, bootstrapCode)) {
      throw new ForbiddenException('Der Bootstrap-Code ist ungültig oder wurde nicht konfiguriert.')
    }

    return this.createRegistrationChallenge(response, config, 'bootstrap', randomBytes(32).toString('base64url'))
  }

  async finishBootstrap(request: Request, response: Response, credential: RegistrationResponseJSON) {
    const config = this.assertSameOrigin(request)
    const flow = this.consumeFlow(request, response, 'bootstrap')
    const registrationInfo = await this.verifyRegistration(credential, flow.challenge, config)
    const recoveryCode = createRecoveryCode()

    const sessionToken = await this.prisma.$transaction(async (transaction) => {
      await transaction.energyAuthState.create({
        data: {
          id: OWNER_ID,
          userHandle: flow.userHandle,
          recoveryCodeHash: hashSecret(recoveryCode),
        },
      })
      await transaction.energyPasskey.create({ data: toPasskeyData(registrationInfo) })
      return this.createSessionRecord(transaction)
    })

    this.setSessionCookie(response, sessionToken, config)
    return { authenticated: true as const, recoveryCode }
  }

  async startRecovery(request: Request, response: Response, recoveryCode: string) {
    const config = this.assertSameOrigin(request)
    const state = await this.prisma.energyAuthState.findUnique({ where: { id: OWNER_ID } })
    if (!state || !secureHashEquals(state.recoveryCodeHash, hashSecret(recoveryCode))) {
      throw new UnauthorizedException('Der Wiederherstellungscode ist ungültig.')
    }

    return this.createRegistrationChallenge(response, config, 'recovery', state.userHandle, state.recoveryCodeHash)
  }

  async finishRecovery(request: Request, response: Response, credential: RegistrationResponseJSON) {
    const config = this.assertSameOrigin(request)
    const flow = this.consumeFlow(request, response, 'recovery')
    const registrationInfo = await this.verifyRegistration(credential, flow.challenge, config)
    const recoveryCode = createRecoveryCode()

    const sessionToken = await this.prisma.$transaction(async (transaction) => {
      const currentState = await transaction.energyAuthState.findUnique({ where: { id: OWNER_ID } })
      if (!currentState || !secureHashEquals(currentState.recoveryCodeHash, flow.recoveryCodeHash ?? '')) {
        throw new UnauthorizedException('Der Wiederherstellungscode wurde zwischenzeitlich ersetzt.')
      }

      await transaction.energyPasskey.deleteMany()
      await transaction.energySession.deleteMany()
      await transaction.energyAuthState.update({
        where: { id: OWNER_ID },
        data: { recoveryCodeHash: hashSecret(recoveryCode) },
      })
      await transaction.energyPasskey.create({ data: toPasskeyData(registrationInfo) })
      return this.createSessionRecord(transaction)
    })

    this.setSessionCookie(response, sessionToken, config)
    return { authenticated: true as const, recoveryCode }
  }

  async startLogin(request: Request, response: Response) {
    const config = this.assertSameOrigin(request)
    const [state, passkeys] = await Promise.all([
      this.prisma.energyAuthState.findUnique({ where: { id: OWNER_ID } }),
      this.prisma.energyPasskey.findMany(),
    ])
    if (!state || passkeys.length === 0) {
      this.logLoginRejected(!state ? 'auth_not_initialized' : 'passkey_not_registered')
      throw new UnauthorizedException('Für diesen Server ist noch kein Passkey eingerichtet.')
    }

    const options = await generateAuthenticationOptions({
      rpID: config.rpID,
      allowCredentials: passkeys.map((passkey) => ({
        id: passkey.credentialId,
        transports: parseTransports(passkey.transports),
      })),
      userVerification: 'required',
    })

    this.storeFlow(response, config, {
      challenge: options.challenge,
      purpose: 'login',
      userHandle: state.userHandle,
      expiresAt: Date.now() + FLOW_LIFETIME_MS,
    })
    return { options }
  }

  async finishLogin(request: Request, response: Response, credential: AuthenticationResponseJSON) {
    const config = this.assertSameOrigin(request)
    const flow = this.consumeFlow(request, response, 'login')
    const passkey = await this.prisma.energyPasskey.findUnique({ where: { credentialId: credential.id } })
    if (!passkey) {
      this.logLoginRejected('credential_not_found')
      throw new UnauthorizedException('Der Passkey konnte nicht verifiziert werden.')
    }

    let verification
    try {
      verification = await verifyAuthenticationResponse({
        response: credential,
        expectedChallenge: flow.challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
        requireUserVerification: true,
        credential: {
          id: passkey.credentialId,
          publicKey: new Uint8Array(passkey.publicKey),
          counter: passkey.counter,
          transports: parseTransports(passkey.transports),
        },
      })
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: 'auth.login.rejected',
          reason: 'verification_exception',
          errorType: getSafeErrorType(error),
        }),
      )
      throw new UnauthorizedException('Der Passkey konnte nicht verifiziert werden.')
    }

    if (!verification.verified) {
      this.logLoginRejected('verification_not_verified')
      throw new UnauthorizedException('Der Passkey konnte nicht verifiziert werden.')
    }
    if (!verification.authenticationInfo.userVerified) {
      this.logLoginRejected('user_not_verified')
      throw new UnauthorizedException('Der Passkey konnte nicht verifiziert werden.')
    }

    const sessionToken = await this.prisma.$transaction(async (transaction) => {
      await transaction.energyPasskey.update({
        where: { credentialId: passkey.credentialId },
        data: { counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() },
      })
      return this.createSessionRecord(transaction)
    })

    this.setSessionCookie(response, sessionToken, config)
    this.logger.log(JSON.stringify({ event: 'auth.login.succeeded' }))
    return { authenticated: true as const }
  }

  async logout(request: Request, response: Response) {
    const config = this.assertSameOrigin(request)
    const sessionToken = readCookie(request, SESSION_COOKIE)
    if (sessionToken) {
      await this.prisma.energySession.deleteMany({ where: { tokenHash: hashSecret(sessionToken) } })
    }
    response.clearCookie(SESSION_COOKIE, cookieOptions(config, '/'))
    return { authenticated: false as const }
  }

  async isAuthenticatedRequest(request: Request): Promise<boolean> {
    const sessionToken = readCookie(request, SESSION_COOKIE)
    if (!sessionToken || !/^[A-Za-z0-9_-]{43}$/.test(sessionToken)) {
      return false
    }

    const tokenHash = hashSecret(sessionToken)
    const session = await this.prisma.energySession.findUnique({ where: { tokenHash } })
    if (!session) {
      return false
    }

    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      await this.prisma.energySession.deleteMany({ where: { tokenHash } })
      return false
    }

    return true
  }

  assertRequestOrigin(request: Request): void {
    this.assertSameOrigin(request)
  }

  private async createRegistrationChallenge(
    response: Response,
    config: WebAuthnConfig,
    purpose: 'bootstrap' | 'recovery',
    userHandle: string,
    recoveryCodeHash?: string,
  ) {
    const options = await generateRegistrationOptions({
      rpName: 'Energie',
      rpID: config.rpID,
      userID: Buffer.from(userHandle, 'base64url'),
      userName: 'owner',
      userDisplayName: 'Energie Tracker',
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    })

    this.storeFlow(response, config, {
      challenge: options.challenge,
      purpose,
      userHandle,
      expiresAt: Date.now() + FLOW_LIFETIME_MS,
      ...(recoveryCodeHash ? { recoveryCodeHash } : {}),
    })
    return { options }
  }

  private async verifyRegistration(credential: RegistrationResponseJSON, challenge: string, config: WebAuthnConfig) {
    let verification
    try {
      verification = await verifyRegistrationResponse({
        response: credential,
        expectedChallenge: challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpID,
        requireUserVerification: true,
      })
    } catch {
      throw new BadRequestException('Die Passkey-Registrierung konnte nicht verifiziert werden.')
    }

    if (!verification.verified || !verification.registrationInfo.userVerified) {
      throw new BadRequestException('Die Passkey-Registrierung konnte nicht verifiziert werden.')
    }

    return verification.registrationInfo
  }

  private storeFlow(response: Response, config: WebAuthnConfig, flow: PendingFlow): void {
    const now = Date.now()
    for (const [key, pending] of this.pendingFlows) {
      if (pending.expiresAt <= now) {
        this.pendingFlows.delete(key)
      }
    }
    if (this.pendingFlows.size >= 100) {
      throw new ServiceUnavailableException('Zu viele offene Anmeldeversuche. Bitte später erneut versuchen.')
    }

    const token = randomBytes(32).toString('base64url')
    this.pendingFlows.set(token, flow)
    response.cookie(FLOW_COOKIE, token, cookieOptions(config, '/api/auth', FLOW_LIFETIME_MS))
  }

  private consumeFlow(request: Request, response: Response, purpose: FlowPurpose): PendingFlow {
    const token = readCookie(request, FLOW_COOKIE)
    const config = this.getWebAuthnConfig()
    response.clearCookie(FLOW_COOKIE, cookieOptions(config, '/api/auth'))
    const flow = token ? this.pendingFlows.get(token) : undefined
    if (token) {
      this.pendingFlows.delete(token)
    }
    if (!flow) {
      if (purpose === 'login') {
        this.logLoginRejected(token ? 'flow_not_found' : 'flow_cookie_missing')
      }
      throw new UnauthorizedException('Die Anmeldeanfrage ist abgelaufen oder ungültig. Bitte erneut beginnen.')
    }

    const failureReason =
      flow.expiresAt <= Date.now() ? 'flow_expired' : flow.purpose !== purpose ? 'flow_purpose_mismatch' : undefined
    if (failureReason) {
      if (purpose === 'login') {
        this.logLoginRejected(failureReason)
      }
      throw new UnauthorizedException('Die Anmeldeanfrage ist abgelaufen oder ungültig. Bitte erneut beginnen.')
    }
    return flow
  }

  private logLoginRejected(reason: LoginRejectionReason): void {
    this.logger.warn(JSON.stringify({ event: 'auth.login.rejected', reason }))
  }

  private async createSessionRecord(transaction: Prisma.TransactionClient): Promise<string> {
    const sessionToken = randomBytes(32).toString('base64url')
    await transaction.energySession.create({
      data: {
        tokenHash: hashSecret(sessionToken),
        expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
      },
    })
    return sessionToken
  }

  private setSessionCookie(response: Response, token: string, config: WebAuthnConfig): void {
    response.cookie(SESSION_COOKIE, token, cookieOptions(config, '/'))
  }

  private assertSameOrigin(request: Request): WebAuthnConfig {
    const config = this.getWebAuthnConfig()
    if (request.get('origin') !== config.origin) {
      throw new ForbiddenException('Die Anfrage muss vom konfigurierten App-Origin stammen.')
    }
    return config
  }

  private isWebAuthnConfigured(): boolean {
    try {
      this.getWebAuthnConfig()
      return true
    } catch {
      return false
    }
  }

  private getWebAuthnConfig(): WebAuthnConfig {
    const config = getWebAuthnSettings(this.config.getOrThrow(ENERGY_NODE_ENV), this.config.get(ENERGY_WEBAUTHN_ORIGIN))
    const parsedOrigin = new URL(config.origin)

    if (
      parsedOrigin.origin !== config.origin ||
      (config.secureCookies && parsedOrigin.protocol !== 'https:') ||
      !(parsedOrigin.hostname === config.rpID || parsedOrigin.hostname.endsWith(`.${config.rpID}`))
    ) {
      throw new ServiceUnavailableException('Die festgelegte WebAuthn-Origin ist ungültig.')
    }

    return config
  }
}

function toPasskeyData(
  registrationInfo: Extract<VerifiedRegistrationResponse, { verified: true }>['registrationInfo'],
) {
  return {
    credentialId: registrationInfo.credential.id,
    publicKey: Buffer.from(registrationInfo.credential.publicKey),
    counter: registrationInfo.credential.counter,
    transports: registrationInfo.credential.transports ? JSON.stringify(registrationInfo.credential.transports) : null,
    deviceType: registrationInfo.credentialDeviceType,
    backedUp: registrationInfo.credentialBackedUp,
  }
}

function cookieOptions(config: WebAuthnConfig, path: string, maxAge?: number) {
  return {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'strict' as const,
    path,
    ...(maxAge === undefined ? {} : { maxAge }),
  }
}

function readCookie(request: Request, name: string): string | undefined {
  const cookies = request.headers.cookie?.split(';') ?? []
  const cookie = cookies.map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))
  return cookie?.slice(name.length + 1)
}

function parseTransports(transports: string | null): Array<AuthenticatorTransport> | undefined {
  if (!transports) {
    return undefined
  }
  try {
    const parsed: unknown = JSON.parse(transports)
    return Array.isArray(parsed) && parsed.every((transport) => typeof transport === 'string')
      ? (parsed as Array<AuthenticatorTransport>)
      : undefined
  } catch {
    return undefined
  }
}

function createRecoveryCode(): string {
  return randomBytes(24).toString('base64url')
}

function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex')
}

function getSafeErrorType(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'UnknownError'
  }

  const errorType = error.constructor.name
  return /^[A-Z][A-Za-z0-9]{0,49}$/.test(errorType) ? errorType : 'Error'
}

function secureStringEquals(left: string, right: string): boolean {
  return timingSafeEqual(Buffer.from(hashSecret(left), 'hex'), Buffer.from(hashSecret(right), 'hex'))
}

function secureHashEquals(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(left) || !/^[a-f0-9]{64}$/.test(right)) {
    return false
  }
  return timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'))
}
