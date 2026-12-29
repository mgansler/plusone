import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'

import {
  CareEntry,
  CareNeed,
  CareNeedCategory,
  CareType,
  isUniqueConstraintError,
  PrismaService,
  Trail,
  TrailArea,
  TrailCondition,
} from '@plusone/trailcare-persistence'

import { isCareTeamOrAdmin } from './auth/auth.decorators'
import { ActiveSession } from './auth/session.service'
import { toCareEntryDto } from './care-entry.mapper'
import { toCareNeedDto } from './care-need.mapper'
import { SweepSettingsDto } from './dto/sweep-settings.dto'
import { CreateTrailDto, TrailAreaDto, TrailAreaInputDto, TrailDto, UpdateTrailDto } from './dto/trail.dto'
import {
  computeTrailStatus,
  DEFAULT_SWEEP_THRESHOLDS,
  SweepPauseInterval,
  SweepStatus,
  SweepThresholds,
} from './sweep-status'

const SWEEP_SETTINGS_ID = 1
const STATUS_RESET_TYPES = [CareType.SWEPT, CareType.CUT_BACK, CareType.REPAIR, CareType.INSPECTION]
const ISSUE_STATUS_TYPES = [
  CareType.CUT_BACK,
  CareType.REPAIR,
  CareType.INSPECTION,
  CareType.FALLEN_TREE,
  CareType.BRANCH_IN_TRAIL,
]

type TrailWithRelations = Trail & {
  trailArea: Pick<TrailArea, 'name'> | null
  aliases: Array<{ name: string }>
  careEntries: Array<CareEntry>
  careNeeds: Array<CareNeed & { category: CareNeedCategory }>
}
type LatestIssueStatus = {
  status: Exclude<SweepStatus, typeof SweepStatus.GREEN> | undefined
  authoritative: boolean
  comment?: string | null
  reportPerformedAt?: Date
  reportCreatedAt?: Date
}
type SweepConfiguration = {
  thresholds: SweepThresholds
  automaticDeteriorationEnabled: boolean
  pauses: Array<SweepPauseInterval>
}

@Injectable()
export class TrailService {
  constructor(private readonly prisma: PrismaService) {}

  async listTrailAreas(session?: ActiveSession): Promise<Array<TrailAreaDto>> {
    const [areas, lastSweeps, statusResets, issueStatuses, configuration] = await Promise.all([
      this.prisma.orm.TrailArea.orderBy((area) => area.name.asc())
        .include('trails', (trails) =>
          trails
            .include('trailArea', (trailArea) => trailArea.select('name'))
            .include('aliases', (aliases) => aliases.orderBy((alias) => alias.name.asc()))
            .include('careEntries', (entries) =>
              entries
                .where({ reportId: null })
                .orderBy((entry) => entry.id.desc())
                .limit(1),
            )
            .include('careNeeds', (careNeeds) =>
              careNeeds.include('category').orderBy((careNeed) => careNeed.createdAt.asc()),
            )
            .orderBy((trail) => trail.name.asc()),
        )
        .all(),
      this.lastSweptAtByTrail(),
      this.lastStatusResetAtByTrail(),
      this.latestIssueStatusByTrail(),
      this.getSweepConfiguration(),
    ])

    return areas.map((area) => ({
      id: area.id,
      name: area.name,
      trails: area.trails.map((trail) =>
        toTrailDto(
          trail,
          lastSweeps.get(trail.id),
          statusResets.get(trail.id),
          issueStatuses.get(trail.id),
          configuration,
          session,
        ),
      ),
    }))
  }

  async getTrail(trailId: number, session?: ActiveSession): Promise<TrailDto> {
    const trail = await this.prisma.orm.Trail.where({ id: trailId })
      .include('trailArea', (trailArea) => trailArea.select('name'))
      .include('aliases', (aliases) => aliases.orderBy((alias) => alias.name.asc()))
      .include('careEntries', (entries) =>
        entries
          .where({ reportId: null })
          .orderBy((entry) => entry.id.desc())
          .limit(1),
      )
      .include('careNeeds', (careNeeds) =>
        careNeeds.include('category').orderBy((careNeed) => careNeed.createdAt.asc()),
      )
      .first()
    if (!trail) {
      throw new NotFoundException()
    }
    const [lastSweeps, statusResets, issueStatuses, configuration] = await Promise.all([
      this.lastSweptAtByTrail(trailId),
      this.lastStatusResetAtByTrail(trailId),
      this.latestIssueStatusByTrail(trailId),
      this.getSweepConfiguration(),
    ])
    return toTrailDto(
      trail,
      lastSweeps.get(trailId),
      statusResets.get(trailId),
      issueStatuses.get(trailId),
      configuration,
      session,
    )
  }

  async getSweepSettings(): Promise<SweepSettingsDto> {
    const configuration = await this.getSweepConfiguration()
    return toSweepSettingsDto(configuration.thresholds, configuration.automaticDeteriorationEnabled)
  }

  async updateSweepSettings(input: SweepSettingsDto): Promise<SweepSettingsDto> {
    validateThresholds(input.sweepGreenMaxDays, input.sweepYellowMaxDays)
    const now = new Date()
    const data = { sweepGreenMaxDays: input.sweepGreenMaxDays, sweepYellowMaxDays: input.sweepYellowMaxDays }
    const settings = await this.prisma.db.transaction(async (tx) => {
      const openPause = await tx.orm.SweepPause.where({ endedAt: null })
        .orderBy((pause) => pause.startedAt.desc())
        .first()
      if (input.automaticDeteriorationEnabled && openPause) {
        await tx.orm.SweepPause.where({ id: openPause.id }).updateFirst({ endedAt: now })
      } else if (!input.automaticDeteriorationEnabled && !openPause) {
        await tx.orm.SweepPause.create({ startedAt: now })
      }

      return tx.orm.SweepSettings.upsert({
        create: { id: SWEEP_SETTINGS_ID, ...data },
        update: data,
        conflictOn: ['id'],
      })
    })
    return toSweepSettingsDto(settings, input.automaticDeteriorationEnabled)
  }

  async createTrailArea(input: TrailAreaInputDto) {
    try {
      return await this.prisma.orm.TrailArea.create({ name: input.name })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ein Trailgebiet mit diesem Namen existiert bereits')
      }
      throw error
    }
  }

  async updateTrailArea(trailAreaId: number, input: TrailAreaInputDto) {
    try {
      const updated = await this.prisma.orm.TrailArea.where({ id: trailAreaId }).updateFirst({ name: input.name })
      if (!updated) {
        throw new NotFoundException()
      }
      return updated
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ein Trailgebiet mit diesem Namen existiert bereits')
      }
      throw error
    }
  }

  async deleteTrailArea(trailAreaId: number) {
    const deleted = await this.prisma.orm.TrailArea.where({ id: trailAreaId }).deleteFirst()
    if (!deleted) {
      throw new NotFoundException()
    }
  }

  async createTrail(trailAreaId: number, input: CreateTrailDto): Promise<TrailDto> {
    const { sweepGreenMaxDays, sweepYellowMaxDays } = validateOverride(
      input.sweepGreenMaxDays,
      input.sweepYellowMaxDays,
    )

    let trail: TrailWithRelations
    try {
      trail = await this.prisma.db.transaction(async (tx) => {
        const created = await tx.orm.Trail.create({
          name: input.name,
          trailAreaId,
          sweepGreenMaxDays,
          sweepYellowMaxDays,
        })
        const aliases = uniqueAliases(input.aliases, input.name)
        if (aliases.length > 0) {
          await tx.orm.TrailAlias.createAll(aliases.map((name) => ({ trailId: created.id, name })))
        }
        return tx.orm.Trail.where({ id: created.id })
          .include('trailArea', (trailArea) => trailArea.select('name'))
          .include('aliases', (aliases) => aliases.orderBy((alias) => alias.name.asc()))
          .include('careEntries', (entries) =>
            entries
              .where({ reportId: null })
              .orderBy((entry) => entry.id.desc())
              .limit(1),
          )
          .include('careNeeds', (careNeeds) =>
            careNeeds.include('category').orderBy((careNeed) => careNeed.createdAt.asc()),
          )
          .firstOrThrow()
      })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ein Trail mit diesem Namen existiert in diesem Gebiet bereits')
      }
      throw error
    }

    return toTrailDto(trail, undefined, undefined, undefined, await this.getSweepConfiguration())
  }

  async updateTrail(trailId: number, input: UpdateTrailDto): Promise<TrailDto> {
    const existing = await this.prisma.orm.Trail.where({ id: trailId }).first()
    if (!existing) {
      throw new NotFoundException()
    }
    // Fields that are not sent keep their stored value, null resets to the global threshold
    const { sweepGreenMaxDays, sweepYellowMaxDays } = validateOverride(
      input.sweepGreenMaxDays === undefined ? existing.sweepGreenMaxDays : input.sweepGreenMaxDays,
      input.sweepYellowMaxDays === undefined ? existing.sweepYellowMaxDays : input.sweepYellowMaxDays,
    )

    try {
      await this.prisma.db.transaction(async (tx) => {
        const updated = await tx.orm.Trail.where({ id: trailId }).updateFirst({
          name: input.name,
          trailAreaId: input.trailAreaId,
          sweepGreenMaxDays,
          sweepYellowMaxDays,
        })
        if (!updated) {
          throw new NotFoundException()
        }
        if (input.aliases !== undefined) {
          await tx.orm.TrailAlias.where({ trailId }).deleteAll()
          const aliases = uniqueAliases(input.aliases, input.name ?? existing.name)
          if (aliases.length > 0) {
            await tx.orm.TrailAlias.createAll(aliases.map((name) => ({ trailId, name })))
          }
        }
      })
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ein Trail mit diesem Namen existiert in diesem Gebiet bereits')
      }
      throw error
    }

    return this.getTrail(trailId)
  }

  async deleteTrail(trailId: number) {
    const deleted = await this.prisma.orm.Trail.where({ id: trailId }).deleteFirst()
    if (!deleted) {
      throw new NotFoundException()
    }
  }

  /** The most recently entered sweep counts, so a correction ("yesterday" after "today") replaces the earlier entry */
  private async lastSweptAtByTrail(trailId?: number): Promise<Map<number, Date>> {
    const sweeps = await this.prisma.orm.CareEntry.where({ type: CareType.SWEPT })
      .with((query) => typeof trailId === 'number' && query.where({ trailId }))
      .select('trailId', 'performedAt')
      .orderBy((entry) => entry.id.desc())
      .all()
    const result = new Map<number, Date>()
    for (const sweep of sweeps) {
      if (!result.has(sweep.trailId)) result.set(sweep.trailId, sweep.performedAt)
    }
    return result
  }

  private async lastStatusResetAtByTrail(trailId?: number): Promise<Map<number, Date>> {
    const [entries, reports] = await Promise.all([
      this.prisma.orm.CareEntry.where((entry) => entry.type.in(STATUS_RESET_TYPES))
        .with((query) => typeof trailId === 'number' && query.where({ trailId }))
        .select('trailId', 'performedAt', 'createdAt')
        .orderBy((entry) => entry.createdAt.desc())
        .orderBy((entry) => entry.id.desc())
        .all(),
      this.prisma.orm.TrailReport.where({ condition: TrailCondition.CLEAR })
        .with((query) => typeof trailId === 'number' && query.where({ trailId }))
        .select('trailId', 'performedAt', 'createdAt')
        .orderBy((report) => report.createdAt.desc())
        .orderBy((report) => report.id.desc())
        .all(),
    ])
    const entryByTrail = new Map<number, (typeof entries)[number]>()
    for (const entry of entries) if (!entryByTrail.has(entry.trailId)) entryByTrail.set(entry.trailId, entry)
    const reportByTrail = new Map<number, (typeof reports)[number]>()
    for (const report of reports) if (!reportByTrail.has(report.trailId)) reportByTrail.set(report.trailId, report)
    const trailIds = new Set([...entryByTrail.keys(), ...reportByTrail.keys()])
    const result = new Map<number, Date>()

    for (const id of trailIds) {
      const entry = entryByTrail.get(id)
      const report = reportByTrail.get(id)
      if (report && (!entry || report.createdAt >= entry.createdAt)) {
        result.set(id, report.performedAt)
      } else if (entry) {
        result.set(id, entry.performedAt)
      }
    }

    return result
  }

  private async latestIssueStatusByTrail(trailId?: number): Promise<Map<number, LatestIssueStatus>> {
    const [entries, reports] = await Promise.all([
      this.prisma.orm.CareEntry.where({ reportId: null })
        .where((entry) => entry.type.in(ISSUE_STATUS_TYPES))
        .with((query) => typeof trailId === 'number' && query.where({ trailId }))
        .select('trailId', 'type', 'createdAt')
        .orderBy((entry) => entry.createdAt.desc())
        .orderBy((entry) => entry.id.desc())
        .all(),
      this.prisma.orm.TrailReport.with((query) => typeof trailId === 'number' && query.where({ trailId }))
        .select('trailId', 'condition', 'performedAt', 'createdAt', 'comment')
        .orderBy((report) => report.createdAt.desc())
        .orderBy((report) => report.id.desc())
        .all(),
    ])
    const entryByTrail = new Map<number, (typeof entries)[number]>()
    for (const entry of entries) if (!entryByTrail.has(entry.trailId)) entryByTrail.set(entry.trailId, entry)
    const reportByTrail = new Map<number, (typeof reports)[number]>()
    for (const report of reports) if (!reportByTrail.has(report.trailId)) reportByTrail.set(report.trailId, report)
    const trailIds = new Set([...entryByTrail.keys(), ...reportByTrail.keys()])
    const result = new Map<number, LatestIssueStatus>()

    for (const id of trailIds) {
      const entry = entryByTrail.get(id)
      const report = reportByTrail.get(id)
      const latestReport = report && (!entry || report.createdAt >= entry.createdAt)
      const reportDates = report ? { reportPerformedAt: report.performedAt, reportCreatedAt: report.createdAt } : {}
      if (latestReport) {
        result.set(id, {
          status: conditionToIssueStatus(report.condition),
          authoritative: true,
          comment: report.comment,
          ...reportDates,
        })
      } else if (entry) {
        result.set(id, { status: careTypeToIssueStatus(entry.type), authoritative: false, ...reportDates })
      }
    }

    return result
  }

  private async getSweepConfiguration(): Promise<SweepConfiguration> {
    const [settings, pauses] = await Promise.all([
      this.prisma.orm.SweepSettings.where({ id: SWEEP_SETTINGS_ID }).first(),
      this.prisma.orm.SweepPause.orderBy((pause) => pause.startedAt.asc()).all(),
    ])
    return {
      thresholds: settings ?? DEFAULT_SWEEP_THRESHOLDS,
      automaticDeteriorationEnabled: !pauses.some((pause) => pause.endedAt === null),
      pauses,
    }
  }
}

function toSweepSettingsDto(settings: SweepThresholds, automaticDeteriorationEnabled: boolean): SweepSettingsDto {
  return {
    sweepGreenMaxDays: settings.sweepGreenMaxDays,
    sweepYellowMaxDays: settings.sweepYellowMaxDays,
    automaticDeteriorationEnabled,
  }
}

function toTrailDto(
  trail: TrailWithRelations,
  lastSweptAt: Date | undefined,
  statusResetAt: Date | undefined,
  latestIssueStatus: LatestIssueStatus | undefined,
  configuration: SweepConfiguration,
  session?: ActiveSession,
): TrailDto {
  const thresholds = {
    sweepGreenMaxDays: trail.sweepGreenMaxDays ?? configuration.thresholds.sweepGreenMaxDays,
    sweepYellowMaxDays: trail.sweepYellowMaxDays ?? configuration.thresholds.sweepYellowMaxDays,
  }
  const { status: computedStatus, daysSinceSwept } = computeTrailStatus(
    lastSweptAt,
    statusResetAt,
    latestIssueStatus?.authoritative ? undefined : latestIssueStatus?.status,
    thresholds,
    configuration.pauses,
  )
  const status =
    latestIssueStatus?.authoritative && latestIssueStatus.status !== undefined
      ? latestIssueStatus.status
      : computedStatus
  const lastCareEntry = trail.careEntries[0]
  const lastControlAt =
    latestIssueStatus?.reportCreatedAt &&
    (!lastCareEntry || latestIssueStatus.reportCreatedAt >= lastCareEntry.createdAt)
      ? latestIssueStatus.reportPerformedAt
      : undefined

  const result: TrailDto = {
    id: trail.id,
    name: trail.name,
    trailAreaId: trail.trailAreaId,
    trailAreaName: trail.trailArea?.name ?? '',
    aliases: trail.aliases.map((alias) => alias.name),
    ...thresholds,
    hasCustomSweepThresholds: trail.sweepGreenMaxDays !== null,
    sweepStatus: status,
    hasActiveObstacle: latestIssueStatus?.status !== undefined,
    ...(latestIssueStatus?.authoritative && latestIssueStatus.status === SweepStatus.RED
      ? {
          activeObstacleReportComment: latestIssueStatus.comment ?? '',
          activeObstacleReportPerformedAt: latestIssueStatus.reportPerformedAt,
        }
      : {}),
    ...(lastControlAt ? { lastControlAt } : {}),
    lastSweptAt,
    daysSinceSwept,
    lastCareEntry: lastCareEntry && toCareEntryDto(lastCareEntry, session),
  }

  // Care needs are only visible to CARE_TEAM and ADMIN
  if (session && isCareTeamOrAdmin(session.role)) {
    const careNeeds = trail.careNeeds.map(toCareNeedDto)
    result.careNeeds = careNeeds
    result.hasActiveCareNeeds = careNeeds.some((cn) => !cn.isDone)
  }

  return result
}

function conditionToIssueStatus(condition: TrailCondition): Exclude<SweepStatus, typeof SweepStatus.GREEN> | undefined {
  switch (condition) {
    case TrailCondition.PASSABLE_OBSTRUCTION:
      return SweepStatus.YELLOW
    case TrailCondition.DANGEROUS_OBSTRUCTION:
      return SweepStatus.RED
    case TrailCondition.CLEAR:
      return undefined
  }
}

function careTypeToIssueStatus(type: CareType): Exclude<SweepStatus, typeof SweepStatus.GREEN> | undefined {
  switch (type) {
    case CareType.FALLEN_TREE:
      return SweepStatus.RED
    case CareType.BRANCH_IN_TRAIL:
      return SweepStatus.YELLOW
    case CareType.CUT_BACK:
    case CareType.REPAIR:
    case CareType.INSPECTION:
      return undefined
    case CareType.SWEPT:
      return undefined
  }
}

function validateThresholds(green: number, yellow: number) {
  if (yellow < green) {
    throw new BadRequestException('Der Schwellwert für Gelb muss mindestens so groß sein wie der für Grün')
  }
}

/** A trail either deviates with both thresholds or with none, so green can never exceed the global yellow */
function validateOverride(green: number | null | undefined, yellow: number | null | undefined) {
  if (green == null && yellow == null) {
    return { sweepGreenMaxDays: null, sweepYellowMaxDays: null }
  }
  if (green == null || yellow == null) {
    throw new BadRequestException('Grün und Gelb können nur zusammen vom Standard abweichen')
  }
  validateThresholds(green, yellow)
  return { sweepGreenMaxDays: green, sweepYellowMaxDays: yellow }
}

/** Drop duplicates and aliases that equal the trail name (case insensitive) */
function uniqueAliases(aliases: Array<string> | undefined, trailName: string): Array<string> {
  const seen = new Set([trailName.toLocaleLowerCase('de')])
  return (aliases ?? []).filter((alias) => {
    const key = alias.toLocaleLowerCase('de')
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}
