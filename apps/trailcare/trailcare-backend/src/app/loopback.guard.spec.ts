import { ForbiddenException, ExecutionContext } from '@nestjs/common'
import { describe, expect, it } from 'vitest'

import { LoopbackGuard } from './loopback.guard'

describe('LoopbackGuard', () => {
  const guard = new LoopbackGuard()

  function createContext(remoteAddress: string | undefined): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          socket: { remoteAddress },
          headers: { 'x-forwarded-for': '127.0.0.1' },
        }),
      }),
    } as unknown as ExecutionContext
  }

  it.each(['127.0.0.1', '127.0.0.2', '::1', '::ffff:127.0.0.1'])('allows loopback address %s', (address) => {
    expect(guard.canActivate(createContext(address))).toBe(true)
  })

  it.each(['192.168.1.1', '::ffff:192.168.1.1', undefined])(
    'rejects non-loopback socket address %s even with a forwarded loopback header',
    (address) => {
      expect(() => guard.canActivate(createContext(address))).toThrow(ForbiddenException)
    },
  )
})
