import type { NextFunction, Request, Response } from 'express'

import { createBasicAuthMiddleware } from './basic-auth.middleware'

describe('createBasicAuthMiddleware', () => {
  const createRequest = (path: string, authorization?: string) =>
    ({ path, header: () => authorization }) as unknown as Request

  const createResponse = () =>
    ({
      setHeader: vi.fn(),
      status: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    }) as unknown as Response

  it('allows the configured admin credentials', () => {
    const next = vi.fn() as NextFunction
    const response = createResponse()
    const authorization = `Basic ${Buffer.from('admin:secret').toString('base64')}`

    createBasicAuthMiddleware('secret')(createRequest('/api/articles', authorization), response, next)

    expect(next).toHaveBeenCalledOnce()
    expect(response.status).not.toHaveBeenCalled()
  })

  it('challenges requests without valid credentials', () => {
    const next = vi.fn() as NextFunction
    const response = createResponse()

    createBasicAuthMiddleware('secret')(createRequest('/api/articles'), response, next)

    expect(next).not.toHaveBeenCalled()
    expect(response.setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      'Basic realm="Market News Trader", charset="UTF-8"',
    )
    expect(response.status).toHaveBeenCalledWith(401)
    expect(response.send).toHaveBeenCalledWith('Authentication required')
  })

  it('rejects incorrect credentials', () => {
    const next = vi.fn() as NextFunction
    const response = createResponse()
    const authorization = `Basic ${Buffer.from('admin:wrong').toString('base64')}`

    createBasicAuthMiddleware('secret')(createRequest('/api/articles', authorization), response, next)

    expect(next).not.toHaveBeenCalled()
    expect(response.status).toHaveBeenCalledWith(401)
  })

  it('allows the internal health check without credentials', () => {
    const next = vi.fn() as NextFunction
    const response = createResponse()

    createBasicAuthMiddleware('secret')(createRequest('/api/health'), response, next)

    expect(next).toHaveBeenCalledOnce()
    expect(response.status).not.toHaveBeenCalled()
  })

  it('leaves local development unauthenticated when no password is configured', () => {
    const next = vi.fn() as NextFunction
    const response = createResponse()

    createBasicAuthMiddleware()(createRequest('/api/articles'), response, next)

    expect(next).toHaveBeenCalledOnce()
    expect(response.status).not.toHaveBeenCalled()
  })
})
