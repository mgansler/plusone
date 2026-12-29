import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common'
import { Response } from 'express'

import { isStructuredError } from '@plusone/elgato-persistence'

@Catch()
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (!isStructuredError(exception)) {
      throw exception
    }

    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()

    const status = exception.code === 'RUNTIME.NO_ROWS' ? HttpStatus.NOT_FOUND : HttpStatus.INTERNAL_SERVER_ERROR

    response.status(status).json({
      statusCode: status,
      message: exception.message,
    })
  }
}
