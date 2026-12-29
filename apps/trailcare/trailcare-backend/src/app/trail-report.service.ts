import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

import { PrismaService, Role } from '@plusone/trailcare-persistence'

import { ActiveSession } from './auth/session.service'
import { UNDO_WINDOW_MS } from './care-entry.mapper'
import { CreateTrailReportDto, toTrailReportDto, TrailReportDto, UpdateTrailReportDto } from './dto/trail-report.dto'

const MAX_FUTURE_MS = 5 * 60 * 1000

@Injectable()
export class TrailReportService {
  constructor(private readonly prisma: PrismaService) {}

  async listReports(trailId: number, session: ActiveSession): Promise<Array<TrailReportDto>> {
    if (!(await this.prisma.orm.Trail.where({ id: trailId }).first())) {
      throw new NotFoundException()
    }

    const reports = await this.prisma.orm.TrailReport.where({ trailId })
      .include('workEntries', (entries) => entries.orderBy((entry) => entry.id.asc()))
      .orderBy((report) => report.performedAt.desc())
      .orderBy((report) => report.id.desc())
      .all()
    return reports.map((report) => toTrailReportDto(report, session.id))
  }

  async createReport(trailId: number, input: CreateTrailReportDto, session: ActiveSession): Promise<TrailReportDto> {
    if (!(await this.prisma.orm.Trail.where({ id: trailId }).first())) {
      throw new NotFoundException()
    }

    const performedAt = input.performedAt ?? new Date()
    if (performedAt.getTime() > Date.now() + MAX_FUTURE_MS) {
      throw new BadRequestException('Das Datum darf nicht in der Zukunft liegen')
    }

    const comment = emptyToNull(input.comment)
    const performedBy = emptyToNull(input.performedBy)
    const report = await this.prisma.db.transaction(async (tx) => {
      const created = await tx.orm.TrailReport.create({
        trailId,
        condition: input.condition,
        performedAt,
        comment,
        performedBy,
        createdBySessionId: session.id,
      })
      const workEntries = input.workTypes ?? []
      if (workEntries.length > 0) {
        await tx.orm.CareEntry.createAll(
          workEntries.map((type) => ({
            trailId,
            reportId: created.id,
            type,
            performedAt,
            comment,
            performedBy,
            createdBySessionId: session.id,
          })),
        )
      }
      return tx.orm.TrailReport.where({ id: created.id })
        .include('workEntries', (entries) => entries.orderBy((entry) => entry.id.asc()))
        .firstOrThrow()
    })

    return toTrailReportDto(report, session.id)
  }

  async updateReport(trailId: number, reportId: number, input: UpdateTrailReportDto): Promise<TrailReportDto> {
    const report = await this.prisma.orm.TrailReport.where({ id: reportId })
      .include('workEntries', (entries) => entries.orderBy((entry) => entry.id.asc()))
      .first()
    if (!report || report.trailId !== trailId) {
      throw new NotFoundException()
    }

    const performedAt = input.performedAt ?? report.performedAt
    if (performedAt.getTime() > Date.now() + MAX_FUTURE_MS) {
      throw new BadRequestException('Das Datum darf nicht in der Zukunft liegen')
    }
    const comment = input.comment === undefined ? report.comment : emptyToNull(input.comment)
    const performedBy = input.performedBy === undefined ? report.performedBy : emptyToNull(input.performedBy)
    const updated = await this.prisma.db.transaction(async (tx) => {
      const reportUpdate = await tx.orm.TrailReport.where({ id: reportId }).updateFirst({
        condition: input.condition,
        performedAt: input.performedAt,
        comment: input.comment === undefined ? undefined : comment,
        performedBy: input.performedBy === undefined ? undefined : performedBy,
      })
      if (!reportUpdate) {
        throw new NotFoundException()
      }

      const workEntries = await tx.orm.CareEntry.where({ reportId }).all()
      if (input.workTypes === undefined) {
        const workEntryUpdate = {
          performedAt: input.performedAt,
          comment: input.comment === undefined ? undefined : comment,
          performedBy: input.performedBy === undefined ? undefined : performedBy,
        }
        await Promise.all(
          workEntries.map((entry) => tx.orm.CareEntry.where({ id: entry.id }).updateFirst(workEntryUpdate)),
        )
      } else {
        if (workEntries.length > 0) {
          await tx.orm.CareEntry.where({ reportId }).deleteAll()
        }
        if (input.workTypes.length > 0) {
          await tx.orm.CareEntry.createAll(
            input.workTypes.map((type) => ({
              trailId,
              reportId,
              type,
              performedAt,
              comment,
              performedBy,
              createdBySessionId: report.createdBySessionId,
            })),
          )
        }
      }

      return tx.orm.TrailReport.where({ id: reportId })
        .include('workEntries', (entries) => entries.orderBy((entry) => entry.id.asc()))
        .firstOrThrow()
    })

    return toTrailReportDto(updated, '')
  }

  async deleteReport(trailId: number, reportId: number, session: ActiveSession): Promise<void> {
    const report = await this.prisma.orm.TrailReport.where({ id: reportId }).first()
    if (!report || report.trailId !== trailId) {
      throw new NotFoundException()
    }

    const undoableUntil = report.createdAt.getTime() + UNDO_WINDOW_MS
    if (session.role !== Role.ADMIN && (report.createdBySessionId !== session.id || undoableUntil <= Date.now())) {
      throw new ForbiddenException('Die Kontrollmeldung kann nicht mehr rückgängig gemacht werden')
    }

    await this.prisma.orm.TrailReport.where({ id: reportId }).deleteFirst()
  }
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}
