import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { PrismaService, Role } from '@plusone/trailcare-persistence'

import { ActiveSession } from './auth/session.service'
import { toCareEntryDto, undoableUntil } from './care-entry.mapper'
import {
  CareEntryDto,
  CreateCareEntryDto,
  PaginatedAdminCareEntriesDto,
  UpdateCareEntryDto,
} from './dto/care-entry.dto'
import { TRAILCARE_ADMIN_ACTIVITY_PAGE_SIZE, ValidatedConfig } from './config'

/** Allow some clock skew between phone and server */
const MAX_FUTURE_MS = 5 * 60 * 1000

@Injectable()
export class CareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<ValidatedConfig, true>,
  ) {}

  async listEntries(trailId: number, session?: ActiveSession): Promise<Array<CareEntryDto>> {
    await this.requireTrail(trailId)
    const entries = await this.prisma.careEntry.findMany({
      where: { trailId, reportId: null },
      orderBy: [{ performedAt: 'desc' }, { id: 'desc' }],
    })
    return entries.map((entry) => toCareEntryDto(entry, session))
  }

  async listAllEntries(cursor?: number): Promise<PaginatedAdminCareEntriesDto> {
    if (cursor === 0) {
      throw new BadRequestException('Der Cursor muss eine positive oder negative ID sein')
    }

    const pageSize = this.config.get(TRAILCARE_ADMIN_ACTIVITY_PAGE_SIZE)
    const isReportCursor = cursor !== undefined && cursor < 0
    const cursorId = cursor === undefined ? undefined : Math.abs(cursor)
    const anchor =
      cursorId === undefined
        ? undefined
        : isReportCursor
          ? await this.prisma.trailReport.findUnique({
              where: { id: cursorId },
              select: { id: true, performedAt: true },
            })
          : await this.prisma.careEntry.findUnique({
              where: { id: cursorId },
              select: { id: true, performedAt: true },
            })
    if (cursor !== undefined && !anchor) {
      throw new BadRequestException('Der Cursor verweist auf keinen Logeintrag')
    }

    const careEntryWhere = !anchor
      ? { reportId: null }
      : {
          reportId: null,
          OR: [
            { performedAt: { lt: anchor.performedAt } },
            ...(isReportCursor
              ? [{ performedAt: anchor.performedAt }]
              : [{ performedAt: anchor.performedAt, id: { lt: anchor.id } }]),
          ],
        }
    const reportWhere = !anchor
      ? {}
      : {
          OR: [
            { performedAt: { lt: anchor.performedAt } },
            ...(isReportCursor ? [{ performedAt: anchor.performedAt, id: { lt: anchor.id } }] : []),
          ],
        }

    const [careEntryCount, reportCount, careEntries, reports] = await this.prisma.$transaction([
      this.prisma.careEntry.count({ where: { reportId: null } }),
      this.prisma.trailReport.count(),
      this.prisma.careEntry.findMany({
        where: careEntryWhere,
        take: pageSize + 1,
        include: { trail: { select: { name: true, trailArea: { select: { name: true } } } } },
        orderBy: [{ performedAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.trailReport.findMany({
        where: reportWhere,
        take: pageSize + 1,
        include: {
          workEntries: { select: { type: true }, orderBy: { id: 'asc' } },
          trail: { select: { name: true, trailArea: { select: { name: true } } } },
        },
        orderBy: [{ performedAt: 'desc' }, { id: 'desc' }],
      }),
    ])
    const activities = [
      ...careEntries.map((entry) => ({
        kind: 'CARE_ENTRY' as const,
        id: entry.id,
        trailId: entry.trailId,
        type: entry.type,
        performedAt: entry.performedAt,
        comment: entry.comment ?? undefined,
        performedBy: entry.performedBy ?? undefined,
        createdAt: entry.createdAt,
        trailName: entry.trail.name,
        trailAreaName: entry.trail.trailArea.name,
      })),
      ...reports.map((report) => ({
        kind: 'TRAIL_REPORT' as const,
        id: report.id,
        trailId: report.trailId,
        condition: report.condition,
        workTypes: report.workEntries.map((entry) => entry.type),
        performedAt: report.performedAt,
        comment: report.comment ?? undefined,
        performedBy: report.performedBy ?? undefined,
        createdAt: report.createdAt,
        trailName: report.trail.name,
        trailAreaName: report.trail.trailArea.name,
      })),
    ].sort(
      (left, right) =>
        right.performedAt.getTime() - left.performedAt.getTime() ||
        (left.kind === right.kind ? 0 : left.kind === 'TRAIL_REPORT' ? -1 : 1) ||
        right.id - left.id,
    )
    const hasMore = activities.length > pageSize
    const content = activities.slice(0, pageSize)
    const lastEntry = content[content.length - 1]

    return {
      content,
      pageSize,
      totalCount: careEntryCount + reportCount,
      lastCursor: hasMore && lastEntry ? (lastEntry.kind === 'TRAIL_REPORT' ? -lastEntry.id : lastEntry.id) : undefined,
    }
  }

  async createEntry(trailId: number, input: CreateCareEntryDto, session: ActiveSession): Promise<CareEntryDto> {
    await this.requireTrail(trailId)
    const performedAt = input.performedAt ?? new Date()
    validatePerformedAt(performedAt)

    const entry = await this.prisma.careEntry.create({
      data: {
        trailId,
        type: input.type,
        performedAt,
        comment: emptyToNull(input.comment),
        performedBy: emptyToNull(input.performedBy),
        createdBySessionId: session.id,
      },
    })
    return toCareEntryDto(entry, session)
  }

  async updateEntry(entryId: number, input: UpdateCareEntryDto, session: ActiveSession): Promise<CareEntryDto> {
    await this.requireStandaloneEntry(entryId)
    if (input.performedAt) {
      validatePerformedAt(input.performedAt)
    }

    const entry = await this.prisma.careEntry.update({
      where: { id: entryId },
      data: {
        type: input.type,
        performedAt: input.performedAt,
        comment: input.comment === undefined ? undefined : emptyToNull(input.comment),
        performedBy: input.performedBy === undefined ? undefined : emptyToNull(input.performedBy),
      },
    })
    return toCareEntryDto(entry, session)
  }

  /** Admins may delete any entry, everybody else only undo their own entry shortly after creating it */
  async deleteEntry(entryId: number, session: ActiveSession): Promise<void> {
    const entry = await this.requireStandaloneEntry(entryId)
    if (session.role !== Role.ADMIN && !undoableUntil(entry, session)) {
      throw new ForbiddenException('Der Eintrag kann nicht mehr rückgängig gemacht werden')
    }
    await this.prisma.careEntry.delete({ where: { id: entryId } })
  }

  private async requireTrail(trailId: number) {
    if ((await this.prisma.trail.count({ where: { id: trailId } })) === 0) {
      throw new NotFoundException()
    }
  }

  private async requireEntry(entryId: number) {
    const entry = await this.prisma.careEntry.findUnique({ where: { id: entryId } })
    if (!entry) {
      throw new NotFoundException()
    }
    return entry
  }

  private async requireStandaloneEntry(entryId: number) {
    const entry = await this.requireEntry(entryId)
    if (entry.reportId !== null) {
      throw new BadRequestException('Gebündelte Pflegeaktionen können nur mit dem Report geändert werden')
    }
    return entry
  }
}

function validatePerformedAt(performedAt: Date) {
  if (performedAt.getTime() > Date.now() + MAX_FUTURE_MS) {
    throw new BadRequestException('Das Datum darf nicht in der Zukunft liegen')
  }
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}
