import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

import { PrismaService } from '@plusone/trailcare-persistence'

import { isCareTeamOrAdmin } from './auth/auth.decorators'
import { ActiveSession } from './auth/session.service'
import { toCareNeedDto } from './care-need.mapper'
import { CareNeedDto, CreateCareNeedDto, UpdateCareNeedDto } from './dto/care-need.dto'

@Injectable()
export class CareNeedService {
  constructor(private readonly prisma: PrismaService) {}

  async getCareNeeds(trailId: number): Promise<Array<CareNeedDto>> {
    const trail = await this.prisma.orm.Trail.where({ id: trailId }).first()
    if (!trail) {
      throw new NotFoundException('Trail nicht gefunden')
    }

    const careNeeds = await this.prisma.orm.CareNeed.where({ trailId })
      .include('category')
      .orderBy((careNeed) => careNeed.createdAt.asc())
      .all()
    return careNeeds.map(toCareNeedDto)
  }

  async createCareNeed(trailId: number, input: CreateCareNeedDto): Promise<CareNeedDto> {
    const trail = await this.prisma.orm.Trail.where({ id: trailId }).first()
    if (!trail) {
      throw new NotFoundException('Trail nicht gefunden')
    }

    // Verify category exists and is not soft-deleted
    const category = await this.prisma.orm.CareNeedCategory.where({ id: input.categoryId }).first()
    if (!category || category.deletedAt) {
      throw new BadRequestException('Kategorie nicht verfügbar')
    }

    const careNeed = await this.prisma.orm.CareNeed.include('category').create({
      trailId,
      categoryId: input.categoryId,
      description: input.description || null,
    })
    return toCareNeedDto(careNeed)
  }

  async updateCareNeed(id: number, input: UpdateCareNeedDto): Promise<CareNeedDto> {
    const existing = await this.prisma.orm.CareNeed.where({ id }).first()
    if (!existing) {
      throw new NotFoundException('Pflegebedarf nicht gefunden')
    }

    const data: { categoryId?: number; description?: string | null; isDone?: boolean; doneAt?: Date | null } = {}
    if (input.categoryId !== undefined) {
      // Verify category exists and is not soft-deleted
      const category = await this.prisma.orm.CareNeedCategory.where({ id: input.categoryId }).first()
      if (!category || category.deletedAt) {
        throw new BadRequestException('Kategorie nicht verfügbar')
      }
      data.categoryId = input.categoryId
    }
    if (input.description !== undefined) {
      data.description = input.description || null
    }
    if (input.isDone !== undefined) {
      data.isDone = input.isDone
      if (input.isDone) {
        data.doneAt = new Date()
      } else {
        data.doneAt = null
      }
    }

    const careNeed = await this.prisma.orm.CareNeed.where({ id }).include('category').updateFirst(data)
    if (!careNeed) {
      throw new NotFoundException('Pflegebedarf nicht gefunden')
    }
    return toCareNeedDto(careNeed)
  }

  async deleteCareNeed(id: number) {
    const existing = await this.prisma.orm.CareNeed.where({ id }).first()
    if (!existing) {
      throw new NotFoundException('Pflegebedarf nicht gefunden')
    }
    await this.prisma.orm.CareNeed.where({ id }).deleteFirst()
  }

  async toggleCareNeedDone(id: number): Promise<CareNeedDto> {
    const existing = await this.prisma.orm.CareNeed.where({ id }).first()
    if (!existing) {
      throw new NotFoundException('Pflegebedarf nicht gefunden')
    }

    const isDone = !existing.isDone
    const careNeed = await this.prisma.orm.CareNeed.where({ id })
      .include('category')
      .updateFirst({
        isDone,
        doneAt: isDone ? new Date() : null,
      })
    if (!careNeed) {
      throw new NotFoundException('Pflegebedarf nicht gefunden')
    }
    return toCareNeedDto(careNeed)
  }

  /** Check if the current session has access to care needs data */
  static canAccessCareNeeds(session?: ActiveSession): boolean {
    return session !== undefined && isCareTeamOrAdmin(session.role)
  }
}
