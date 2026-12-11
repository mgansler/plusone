import { isIP } from 'node:net'

import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common'
import { Request } from 'express'

@Injectable()
export class LoopbackGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>()
    const remoteAddress = request.socket.remoteAddress
    const address = remoteAddress?.startsWith('::ffff:') ? remoteAddress.slice(7) : remoteAddress

    if (address === '::1' || (isIP(address ?? '') === 4 && address?.startsWith('127.'))) {
      return true
    }

    throw new ForbiddenException('Only loopback requests are allowed')
  }
}
