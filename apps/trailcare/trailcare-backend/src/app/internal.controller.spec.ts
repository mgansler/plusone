import { INestApplication } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { BackupService } from './backup.service'
import { SessionGuard } from './auth/session.guard'
import { SessionService } from './auth/session.service'
import { InternalController } from './internal.controller'

describe('InternalController', () => {
  let app: INestApplication
  const backupService = { createBackup: vi.fn() }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [InternalController],
      providers: [
        { provide: BackupService, useValue: backupService },
        { provide: SessionService, useValue: { findSession: vi.fn() } },
        { provide: APP_GUARD, useClass: SessionGuard },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix('api')
    await app.init()
  })

  afterAll(() => app.close())

  beforeEach(() => vi.resetAllMocks())

  it('creates a backup through the internal endpoint without an admin session', async () => {
    const backup = {
      fileName: 'backup-2026-12-11T00-00-00-000Z.db',
      path: '/backups/backup-2026-12-11T00-00-00-000Z.db',
      sizeBytes: 123,
      createdAt: '2026-12-11T00:00:00.000Z',
    }
    backupService.createBackup.mockResolvedValue(backup)

    await request(app.getHttpServer()).post('/api/internal/backup').expect(201, backup)

    expect(backupService.createBackup).toHaveBeenCalledOnce()
  })
})
