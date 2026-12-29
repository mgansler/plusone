import { Injectable, NotFoundException } from '@nestjs/common'

import { AccessPassword, PrismaService } from '@plusone/trailcare-persistence'

import { generatePassword, hashPassword } from './auth/password-hash'
import {
  AccessPasswordDto,
  AccessPasswordWithSecretDto,
  CreateAccessPasswordDto,
  RotateAccessPasswordDto,
  UpdateAccessPasswordDto,
} from './dto/access-password.dto'

type AccessPasswordWithSessions = AccessPassword & { sessions: Array<{ id: string }> }

@Injectable()
export class AccessPasswordService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<Array<AccessPasswordDto>> {
    const passwords = await this.prisma.orm.AccessPassword.include('sessions', (sessions) =>
      sessions.where((session) => session.expiresAt.gt(new Date())).select('id'),
    )
      .orderBy((password) => password.createdAt.asc())
      .all()
    return passwords.map(toDto)
  }

  async create(input: CreateAccessPasswordDto): Promise<AccessPasswordWithSecretDto> {
    const password = input.password ?? generatePassword()
    const created = await this.prisma.orm.AccessPassword.include('sessions', (sessions) =>
      sessions.where((session) => session.expiresAt.gt(new Date())).select('id'),
    ).create({ label: input.label, passwordHash: await hashPassword(password), isCareTeam: input.isCareTeam ?? false })
    return { ...toDto(created), password }
  }

  async updateLabel(id: number, input: UpdateAccessPasswordDto): Promise<AccessPasswordDto> {
    if (!(await this.prisma.orm.AccessPassword.where({ id }).select('id').first())) {
      throw new NotFoundException()
    }
    const data: { label?: string; isCareTeam?: boolean } = {}
    if (input.label !== undefined) {
      data.label = input.label
    }
    if (input.isCareTeam !== undefined) {
      data.isCareTeam = input.isCareTeam
    }
    const updated = await this.prisma.orm.AccessPassword.where({ id })
      .include('sessions', (sessions) => sessions.where((session) => session.expiresAt.gt(new Date())).select('id'))
      .updateFirst(data)
    if (!updated) {
      throw new NotFoundException()
    }
    return toDto(updated)
  }

  /** Sets a new password and logs out every device that used the old one */
  async rotate(id: number, input: RotateAccessPasswordDto): Promise<AccessPasswordWithSecretDto> {
    if (!(await this.prisma.orm.AccessPassword.where({ id }).select('id').first())) {
      throw new NotFoundException()
    }
    const password = input.password ?? generatePassword()
    const rotated = await this.prisma.db.transaction(async (tx) => {
      await tx.orm.Session.where({ accessPasswordId: id }).deleteAll()
      const updated = await tx.orm.AccessPassword.where({ id })
        .include('sessions', (sessions) => sessions.where((session) => session.expiresAt.gt(new Date())).select('id'))
        .updateFirst({ passwordHash: await hashPassword(password), lastUsedAt: null })
      if (!updated) {
        throw new NotFoundException()
      }
      return updated
    })
    return { ...toDto(rotated), password }
  }

  async delete(id: number): Promise<void> {
    // Sessions are removed by the cascading relation
    const deleted = await this.prisma.orm.AccessPassword.where({ id }).deleteFirst()
    if (!deleted) {
      throw new NotFoundException()
    }
  }
}

function toDto(password: AccessPasswordWithSessions): AccessPasswordDto {
  return {
    id: password.id,
    label: password.label,
    activeSessions: password.sessions.length,
    lastUsedAt: password.lastUsedAt ?? undefined,
    createdAt: password.createdAt,
    updatedAt: password.updatedAt,
    isCareTeam: password.isCareTeam,
  }
}
