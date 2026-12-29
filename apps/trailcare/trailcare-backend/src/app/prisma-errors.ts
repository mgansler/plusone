import { ConflictException, NotFoundException } from '@nestjs/common'

import { isUniqueConstraintError } from '@plusone/trailcare-persistence'

/** Translate well known Prisma errors into HTTP errors */
export function rethrowPrismaError(error: unknown, conflictMessage: string): never {
  if (isUniqueConstraintError(error)) {
    throw new ConflictException(conflictMessage)
  }
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
    throw new NotFoundException()
  }
  throw error
}
