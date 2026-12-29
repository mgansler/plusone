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
    const entries = await this.prisma.orm.CareEntry.where({ trailId, reportId: null })
      .orderBy((entry) => entry.performedAt.desc())
      .orderBy((entry) => entry.id.desc())
      .all()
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
          ? await this.prisma.orm.TrailReport.where({ id: cursorId }).select('id', 'performedAt').first()
          : await this.prisma.orm.CareEntry.where({ id: cursorId }).select('id', 'performedAt').first()
    if (cursor !== undefined && !anchor) {
      throw new BadRequestException('Der Cursor verweist auf keinen Logeintrag')
    }

    const [careEntryCount, reportCount, allCareEntries, allReports] = await this.prisma.db.transaction((tx) =>
      Promise.all([
        tx.orm.CareEntry.where({ reportId: null }).aggregate((aggregate) => ({ count: aggregate.count() })),
        tx.orm.TrailReport.aggregate((aggregate) => ({ count: aggregate.count() })),
        tx.orm.CareEntry.where({ reportId: null })
          .include('trail', (trail) => trail.include('trailArea', (area) => area.select('name')))
          .orderBy((entry) => entry.performedAt.desc())
          .orderBy((entry) => entry.id.desc())
          .all(),
        tx.orm.TrailReport.include('workEntries', (entries) =>
          entries.select('type').orderBy((entry) => entry.id.asc()),
        )
          .include('trail', (trail) => trail.include('trailArea', (area) => area.select('name')))
          .orderBy((report) => report.performedAt.desc())
          .orderBy((report) => report.id.desc())
          .all(),
      ]),
    )
    const isAfterCursor = (performedAt: Date, id: number, kind: 'CARE_ENTRY' | 'TRAIL_REPORT') => {
      if (!anchor) return true
      const time = performedAt.getTime()
      const anchorTime = anchor.performedAt.getTime()
      if (time < anchorTime) return true
      if (time > anchorTime) return false
      if (isReportCursor) return kind === 'CARE_ENTRY' || id < anchor.id
      return kind === 'CARE_ENTRY' && id < anchor.id
    }
    const careEntries = allCareEntries
      .filter((entry) => isAfterCursor(entry.performedAt, entry.id, 'CARE_ENTRY'))
      .slice(0, pageSize + 1)
    const reports = allReports
      .filter((report) => isAfterCursor(report.performedAt, report.id, 'TRAIL_REPORT'))
      .slice(0, pageSize + 1)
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
        trailName: entry.trail?.name ?? '',
        trailAreaName: entry.trail?.trailArea?.name ?? '',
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
        trailName: report.trail?.name ?? '',
        trailAreaName: report.trail?.trailArea?.name ?? '',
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
      totalCount: careEntryCount.count + reportCount.count,
      lastCursor: hasMore && lastEntry ? (lastEntry.kind === 'TRAIL_REPORT' ? -lastEntry.id : lastEntry.id) : undefined,
    }
  }

  async createEntry(trailId: number, input: CreateCareEntryDto, session: ActiveSession): Promise<CareEntryDto> {
    await this.requireTrail(trailId)
    const performedAt = input.performedAt ?? new Date()
    validatePerformedAt(performedAt)

    const entry = await this.prisma.orm.CareEntry.create({
      trailId,
      type: input.type,
      performedAt,
      comment: emptyToNull(input.comment),
      performedBy: emptyToNull(input.performedBy),
      createdBySessionId: session.id,
    })
    return toCareEntryDto(entry, session)
  }

  async updateEntry(entryId: number, input: UpdateCareEntryDto, session: ActiveSession): Promise<CareEntryDto> {
    await this.requireStandaloneEntry(entryId)
    if (input.performedAt) {
      validatePerformedAt(input.performedAt)
    }

    const entry = await this.prisma.orm.CareEntry.where({ id: entryId }).updateFirst({
      type: input.type,
      performedAt: input.performedAt,
      comment: input.comment === undefined ? undefined : emptyToNull(input.comment),
      performedBy: input.performedBy === undefined ? undefined : emptyToNull(input.performedBy),
    })
    if (!entry) {
      throw new NotFoundException()
    }
    return toCareEntryDto(entry, session)
  }

  /** Admins may delete any entry, everybody else only undo their own entry shortly after creating it */
  async deleteEntry(entryId: number, session: ActiveSession): Promise<void> {
    const entry = await this.requireStandaloneEntry(entryId)
    if (session.role !== Role.ADMIN && !undoableUntil(entry, session)) {
      throw new ForbiddenException('Der Eintrag kann nicht mehr rückgängig gemacht werden')
    }
    await this.prisma.orm.CareEntry.where({ id: entryId }).deleteFirst()
  }

  private async requireTrail(trailId: number) {
    if (!(await this.prisma.orm.Trail.where({ id: trailId }).first())) {
      throw new NotFoundException()
    }
  }

  private async requireEntry(entryId: number) {
    const entry = await this.prisma.orm.CareEntry.where({ id: entryId }).first()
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
