import { timingSafeEqual } from 'node:crypto'

import type { NextFunction, Request, RequestHandler, Response } from 'express'

const HEALTH_PATH = '/api/health'

export function createBasicAuthMiddleware(adminPassword?: string): RequestHandler {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!adminPassword || request.path === HEALTH_PATH) {
      next()
      return
    }

    const match = /^Basic\s+([A-Za-z0-9+/]+={0,2})$/i.exec(request.header('authorization') ?? '')
    if (!match) {
      reject(response)
      return
    }

    const credentials = Buffer.from(match[1], 'base64').toString('utf8')
    const separator = credentials.indexOf(':')
    const username = separator === -1 ? '' : credentials.slice(0, separator)
    const password = separator === -1 ? '' : credentials.slice(separator + 1)

    if (username !== 'admin' || !matchesPassword(password, adminPassword)) {
      reject(response)
      return
    }

    next()
  }
}

function matchesPassword(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual)
  const expectedBytes = Buffer.from(expected)
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes)
}

function reject(response: Response): void {
  response.setHeader('WWW-Authenticate', 'Basic realm="Market News Trader", charset="UTF-8"')
  response.setHeader('Cache-Control', 'no-store')
  response.status(401).send('Authentication required')
}
