import { Controller, Post, UseGuards } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'

import { Public } from './auth/auth.decorators'
import { BackupService } from './backup.service'
import { LoopbackGuard } from './loopback.guard'

@ApiExcludeController()
@Controller('internal')
@UseGuards(LoopbackGuard)
export class InternalController {
  constructor(private readonly backupService: BackupService) {}

  @Post('backup')
  @Public()
  createBackup() {
    return this.backupService.createBackup()
  }
}
