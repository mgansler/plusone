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
    if ((await this.prisma.trail.count({ where: { id: trailId } })) === 0) {
      throw new NotFoundException()
    }

    const reports = await this.prisma.trailReport.findMany({
      where: { trailId },
      include: { workEntries: { orderBy: { id: 'asc' } } },
      orderBy: [{ performedAt: 'desc' }, { id: 'desc' }],
    })
    return reports.map((report) => toTrailReportDto(report, session.id))
  }

  async createReport(trailId: number, input: CreateTrailReportDto, session: ActiveSession): Promise<TrailReportDto> {
    if ((await this.prisma.trail.count({ where: { id: trailId } })) === 0) {
      throw new NotFoundException()
    }

    const performedAt = input.performedAt ?? new Date()
    if (performedAt.getTime() > Date.now() + MAX_FUTURE_MS) {
      throw new BadRequestException('Das Datum darf nicht in der Zukunft liegen')
    }

    const comment = emptyToNull(input.comment)
    const performedBy = emptyToNull(input.performedBy)
    const report = await this.prisma.trailReport.create({
      data: {
        trailId,
        condition: input.condition,
        performedAt,
        comment,
        performedBy,
        createdBySessionId: session.id,
        workEntries: {
          create: (input.workTypes ?? []).map((type) => ({
            trailId,
            type,
            performedAt,
            comment,
            performedBy,
            createdBySessionId: session.id,
          })),
        },
      },
      include: { workEntries: { orderBy: { id: 'asc' } } },
    })

    return toTrailReportDto(report, session.id)
  }

  async updateReport(trailId: number, reportId: number, input: UpdateTrailReportDto): Promise<TrailReportDto> {
    const report = await this.prisma.trailReport.findUnique({
      where: { id: reportId },
      include: { workEntries: { orderBy: { id: 'asc' } } },
    })
    if (!report || report.trailId !== trailId) {
      throw new NotFoundException()
    }

    const performedAt = input.performedAt ?? report.performedAt
    if (performedAt.getTime() > Date.now() + MAX_FUTURE_MS) {
      throw new BadRequestException('Das Datum darf nicht in der Zukunft liegen')
    }
    const comment = input.comment === undefined ? report.comment : emptyToNull(input.comment)
    const performedBy = input.performedBy === undefined ? report.performedBy : emptyToNull(input.performedBy)
    const workEntries =
      input.workTypes === undefined
        ? {
            updateMany: {
              where: {},
              data: {
                performedAt: input.performedAt,
                comment: input.comment === undefined ? undefined : comment,
                performedBy: input.performedBy === undefined ? undefined : performedBy,
              },
            },
          }
        : {
            deleteMany: {},
            create: input.workTypes.map((type) => ({
              trailId,
              type,
              performedAt,
              comment,
              performedBy,
              createdBySessionId: report.createdBySessionId,
            })),
          }
    const updated = await this.prisma.trailReport.update({
      where: { id: reportId },
      data: {
        condition: input.condition,
        performedAt: input.performedAt,
        comment: input.comment === undefined ? undefined : comment,
        performedBy: input.performedBy === undefined ? undefined : performedBy,
        workEntries,
      },
      include: { workEntries: { orderBy: { id: 'asc' } } },
    })

    return toTrailReportDto(updated, '')
  }

  async deleteReport(trailId: number, reportId: number, session: ActiveSession): Promise<void> {
    const report = await this.prisma.trailReport.findUnique({ where: { id: reportId } })
    if (!report || report.trailId !== trailId) {
      throw new NotFoundException()
    }

    const undoableUntil = report.createdAt.getTime() + UNDO_WINDOW_MS
    if (session.role !== Role.ADMIN && (report.createdBySessionId !== session.id || undoableUntil <= Date.now())) {
      throw new ForbiddenException('Die Kontrollmeldung kann nicht mehr rückgängig gemacht werden')
    }

    await this.prisma.trailReport.delete({ where: { id: reportId } })
  }
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}
