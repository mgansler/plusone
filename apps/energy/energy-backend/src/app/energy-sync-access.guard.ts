import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Request } from 'express'

import { ENERGY_NODE_ENV, ENERGY_SYNC_DEV_BYPASS, type ValidatedConfig } from './config'
import { EnergyAuthService } from './energy-auth.service'

@Injectable()
export class EnergySyncAccessGuard implements CanActivate {
  constructor(
    @Inject(EnergyAuthService) private readonly authService: EnergyAuthService,
    @Inject(ConfigService) private readonly config: ConfigService<ValidatedConfig, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>()
    if (await this.authService.isAuthenticatedRequest(request)) {
      this.authService.assertRequestOrigin(request)
      return true
    }

    if (this.config.getOrThrow(ENERGY_NODE_ENV) !== 'production' && this.config.getOrThrow(ENERGY_SYNC_DEV_BYPASS)) {
      return true
    }

    throw new UnauthorizedException('Für die Synchronisierung ist eine Anmeldung erforderlich.')
  }
}
