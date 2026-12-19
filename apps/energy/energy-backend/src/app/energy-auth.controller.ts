import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { ThrottlerGuard } from '@nestjs/throttler'
import type { Request, Response } from 'express'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'

import {
  EnergyAuthResultDto,
  EnergyAuthStatusDto,
  EnergyBootstrapStartDto,
  EnergyLogoutResultDto,
  EnergyPasskeyCredentialEnvelopeDto,
  EnergyRecoveryStartDto,
  EnergyWebAuthnOptionsDto,
} from './energy-auth.dto'
import { EnergyAuthService } from './energy-auth.service'

@Controller('auth')
@UseGuards(ThrottlerGuard)
@ApiTags('auth')
export class EnergyAuthController {
  constructor(@Inject(EnergyAuthService) private readonly authService: EnergyAuthService) {}

  @Get('status')
  @ApiOperation({ operationId: 'getEnergyAuthStatusFromOpenApi' })
  @ApiOkResponse({ type: EnergyAuthStatusDto })
  @Header('Cache-Control', 'no-store')
  getStatus(@Req() request: Request) {
    return this.authService.getStatus(request)
  }

  @Post('bootstrap/options')
  @ApiOperation({ operationId: 'beginEnergyBootstrapFromOpenApi' })
  @ApiOkResponse({ type: EnergyWebAuthnOptionsDto })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  startBootstrap(
    @Body(new ValidationPipe({ transform: true, whitelist: true, expectedType: EnergyBootstrapStartDto }))
    input: EnergyBootstrapStartDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.startBootstrap(request, response, input.bootstrapCode)
  }

  @Post('bootstrap/verify')
  @ApiOperation({ operationId: 'finishEnergyBootstrapFromOpenApi' })
  @ApiOkResponse({ type: EnergyAuthResultDto })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  finishBootstrap(
    @Body(new ValidationPipe({ transform: true, whitelist: true, expectedType: EnergyPasskeyCredentialEnvelopeDto }))
    input: EnergyPasskeyCredentialEnvelopeDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.finishBootstrap(request, response, input.credential as unknown as RegistrationResponseJSON)
  }

  @Post('recovery/options')
  @ApiOperation({ operationId: 'beginEnergyRecoveryFromOpenApi' })
  @ApiOkResponse({ type: EnergyWebAuthnOptionsDto })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  startRecovery(
    @Body(new ValidationPipe({ transform: true, whitelist: true, expectedType: EnergyRecoveryStartDto }))
    input: EnergyRecoveryStartDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.startRecovery(request, response, input.recoveryCode)
  }

  @Post('recovery/verify')
  @ApiOperation({ operationId: 'finishEnergyRecoveryFromOpenApi' })
  @ApiOkResponse({ type: EnergyAuthResultDto })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  finishRecovery(
    @Body(new ValidationPipe({ transform: true, whitelist: true, expectedType: EnergyPasskeyCredentialEnvelopeDto }))
    input: EnergyPasskeyCredentialEnvelopeDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.finishRecovery(request, response, input.credential as unknown as RegistrationResponseJSON)
  }

  @Post('login/options')
  @ApiOperation({ operationId: 'beginEnergyLoginFromOpenApi' })
  @ApiOkResponse({ type: EnergyWebAuthnOptionsDto })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  startLogin(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.authService.startLogin(request, response)
  }

  @Post('login/verify')
  @ApiOperation({ operationId: 'finishEnergyLoginFromOpenApi' })
  @ApiOkResponse({ type: EnergyAuthResultDto })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  finishLogin(
    @Body(new ValidationPipe({ transform: true, whitelist: true, expectedType: EnergyPasskeyCredentialEnvelopeDto }))
    input: EnergyPasskeyCredentialEnvelopeDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.authService.finishLogin(request, response, input.credential as unknown as AuthenticationResponseJSON)
  }

  @Post('logout')
  @ApiOperation({ operationId: 'logoutEnergySessionFromOpenApi' })
  @ApiOkResponse({ type: EnergyLogoutResultDto })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.authService.logout(request, response)
  }
}
