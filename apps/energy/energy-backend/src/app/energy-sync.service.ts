import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common'

import { PrismaService } from '@plusone/energy-persistence'
import type { GasBillingPeriod, Meter, MeterReading } from '@plusone/energy-persistence'

import type {
  EnergyMeterDto,
  EnergyReadingDto,
  EnergySyncChange,
  EnergySyncConflictDto,
  EnergySyncRecord,
  EnergySyncRequestDto,
  EnergySyncResponseDto,
  GasBillingPeriodDto,
} from './energy-sync.dto'

type VersionedRecord = {
  id: string
  version: number
  lastChangeId: string | null
  updatedAt: Date
}

type ApplyResult = {
  accepted: boolean
  serverRecord: EnergySyncRecord | null
}

type EnergyTransaction = { orm: PrismaService['orm'] }

@Injectable()
export class EnergySyncService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async sync(request: EnergySyncRequestDto): Promise<EnergySyncResponseDto> {
    return this.prisma.db.transaction(async (transaction) => {
      const accepted: EnergySyncResponseDto['accepted'] = { meters: [], readings: [], gasBillingPeriods: [] }
      const conflicts: Array<EnergySyncConflictDto> = []

      for (const change of request.meters) {
        const result = await this.applyMeterChange(transaction, change)
        this.collectResult('meters', change.record.id, result, accepted, conflicts)
      }

      for (const change of request.readings) {
        const meter = await transaction.orm.Meter.where({ id: change.record.meterId }).first()
        if (!meter) {
          throw new BadRequestException('Ein Zählerstand verweist auf einen nicht vorhandenen Zähler.')
        }

        const duplicate = await transaction.orm.MeterReading.where({
          meterId: change.record.meterId,
          readingDate: change.record.readingDate,
        }).first()
        if (duplicate && duplicate.id !== change.record.id) {
          conflicts.push({
            entityType: 'reading',
            recordId: change.record.id,
            serverRecord: this.toReadingDto(duplicate),
          })
          continue
        }

        const result = await this.applyReadingChange(transaction, change)
        this.collectResult('readings', change.record.id, result, accepted, conflicts)
      }

      for (const change of request.gasBillingPeriods) {
        const result = await this.applyBillingChange(transaction, change)
        this.collectResult('gasBillingPeriods', change.record.id, result, accepted, conflicts)
      }

      const [meters, readings, gasBillingPeriods] = await Promise.all([
        transaction.orm.Meter.orderBy((meter) => meter.createdAt.asc()).all(),
        transaction.orm.MeterReading.orderBy((reading) => reading.readingDate.asc()).all(),
        transaction.orm.GasBillingPeriod.orderBy((period) => period.periodEnd.asc()).all(),
      ])

      return {
        snapshot: {
          meters: meters.map((meter) => this.toMeterDto(meter)),
          readings: readings.map((reading) => this.toReadingDto(reading)),
          gasBillingPeriods: gasBillingPeriods.map((period) => this.toBillingDto(period)),
        },
        accepted,
        conflicts,
      }
    })
  }

  private async applyMeterChange(
    transaction: EnergyTransaction,
    change: EnergySyncChange<Omit<EnergyMeterDto, 'version'>>,
  ): Promise<ApplyResult> {
    const record = change.record
    if ((record.energyType === 'gas') !== (record.unit === 'm³')) {
      throw new BadRequestException('Die Einheit passt nicht zum Energieträger.')
    }

    return this.applyChange(
      change,
      () => transaction.orm.Meter.where({ id: record.id }).first(),
      (version) =>
        transaction.orm.Meter.create({
          id: record.id,
          label: record.label.trim(),
          energyType: record.energyType,
          unit: record.unit,
          archivedAt: record.archivedAt ? new Date(record.archivedAt) : null,
          createdAt: new Date(record.createdAt),
          updatedAt: new Date(),
          version,
          lastChangeId: change.changeId,
        }),
      async (version) => {
        const updated = await transaction.orm.Meter.where({ id: record.id }).updateFirst({
          label: record.label.trim(),
          energyType: record.energyType,
          unit: record.unit,
          archivedAt: record.archivedAt ? new Date(record.archivedAt) : null,
          updatedAt: new Date(),
          version,
          lastChangeId: change.changeId,
        })
        if (!updated) throw new Error(`Meter ${record.id} was not found`)
        return updated
      },
      (serverRecord) => this.toMeterDto(serverRecord),
    )
  }

  private async applyReadingChange(
    transaction: EnergyTransaction,
    change: EnergySyncChange<Omit<EnergyReadingDto, 'version'>>,
  ): Promise<ApplyResult> {
    const record = change.record
    return this.applyChange(
      change,
      () => transaction.orm.MeterReading.where({ id: record.id }).first(),
      (version) =>
        transaction.orm.MeterReading.create({
          id: record.id,
          meterId: record.meterId,
          readingDate: record.readingDate,
          readingValue: record.readingValue,
          note: record.note,
          updatedAt: new Date(),
          version,
          lastChangeId: change.changeId,
        }),
      async (version) => {
        const updated = await transaction.orm.MeterReading.where({ id: record.id }).updateFirst({
          meterId: record.meterId,
          readingDate: record.readingDate,
          readingValue: record.readingValue,
          note: record.note,
          updatedAt: new Date(),
          version,
          lastChangeId: change.changeId,
        })
        if (!updated) throw new Error(`Meter reading ${record.id} was not found`)
        return updated
      },
      (serverRecord) => this.toReadingDto(serverRecord),
      async () => this.validateReadingOrder(transaction, record),
    )
  }

  private async validateReadingOrder(
    transaction: EnergyTransaction,
    record: Omit<EnergyReadingDto, 'version'>,
  ): Promise<void> {
    const readings = await transaction.orm.MeterReading.where({ meterId: record.meterId }).all()
    const previous = readings
      .filter((reading) => reading.id !== record.id && reading.readingDate < record.readingDate)
      .sort((a, b) => b.readingDate.localeCompare(a.readingDate))[0]
    const next = readings
      .filter((reading) => reading.id !== record.id && reading.readingDate > record.readingDate)
      .sort((a, b) => a.readingDate.localeCompare(b.readingDate))[0]

    if (
      (previous && previous.readingValue > record.readingValue) ||
      (next && next.readingValue < record.readingValue)
    ) {
      throw new ConflictException({
        code: 'ENERGY_READING_ORDER_CONFLICT',
        recordId: record.id,
        previousReading: previous ? { readingDate: previous.readingDate, readingValue: previous.readingValue } : null,
        nextReading: next ? { readingDate: next.readingDate, readingValue: next.readingValue } : null,
        message: 'Der Zählerstand passt nicht zur Reihenfolge der serverseitigen Messwerte.',
      })
    }
  }

  private async applyBillingChange(
    transaction: EnergyTransaction,
    change: EnergySyncChange<Omit<GasBillingPeriodDto, 'version'>>,
  ): Promise<ApplyResult> {
    const record = change.record
    if (record.periodEnd < record.periodStart) {
      throw new BadRequestException('Der Abrechnungszeitraum ist ungültig.')
    }

    return this.applyChange(
      change,
      () => transaction.orm.GasBillingPeriod.where({ id: record.id }).first(),
      (version) =>
        transaction.orm.GasBillingPeriod.create({
          id: record.id,
          periodStart: record.periodStart,
          periodEnd: record.periodEnd,
          consumptionKwh: record.consumptionKwh,
          note: record.note,
          updatedAt: new Date(),
          version,
          lastChangeId: change.changeId,
        }),
      async (version) => {
        const updated = await transaction.orm.GasBillingPeriod.where({ id: record.id }).updateFirst({
          periodStart: record.periodStart,
          periodEnd: record.periodEnd,
          consumptionKwh: record.consumptionKwh,
          note: record.note,
          updatedAt: new Date(),
          version,
          lastChangeId: change.changeId,
        })
        if (!updated) throw new Error(`Gas billing period ${record.id} was not found`)
        return updated
      },
      (serverRecord) => this.toBillingDto(serverRecord),
    )
  }

  private async applyChange<TRecord extends EnergySyncRecord, TStored extends VersionedRecord>(
    change: EnergySyncChange<Omit<TRecord, 'version'>>,
    find: () => Promise<TStored | null>,
    create: (version: number) => Promise<TStored>,
    update: (version: number) => Promise<TStored>,
    serialize: (record: TStored) => TRecord,
    validate?: (existing: TStored | null) => Promise<void>,
  ): Promise<ApplyResult> {
    const existing = await find()
    if (existing?.lastChangeId === change.changeId) {
      return { accepted: true, serverRecord: serialize(existing) }
    }

    if ((!existing && change.baseVersion !== null) || (existing && existing.version !== change.baseVersion)) {
      return { accepted: false, serverRecord: existing ? serialize(existing) : null }
    }

    await validate?.(existing)
    const saved = existing ? await update(existing.version + 1) : await create(1)
    return { accepted: true, serverRecord: serialize(saved) }
  }

  private collectResult(
    collection: keyof EnergySyncResponseDto['accepted'],
    recordId: string,
    result: ApplyResult,
    accepted: EnergySyncResponseDto['accepted'],
    conflicts: Array<EnergySyncConflictDto>,
  ) {
    if (result.accepted) {
      accepted[collection].push(recordId)
      return
    }

    const entityType = collection === 'meters' ? 'meter' : collection === 'readings' ? 'reading' : 'gasBillingPeriod'
    conflicts.push({ entityType, recordId, serverRecord: result.serverRecord })
  }

  private toMeterDto(record: Meter): EnergyMeterDto {
    return {
      id: record.id,
      label: record.label,
      energyType: record.energyType,
      unit: record.unit as 'kWh' | 'm³',
      createdAt: record.createdAt.toISOString(),
      archivedAt: record.archivedAt?.toISOString() ?? null,
      updatedAt: record.updatedAt.toISOString(),
      version: record.version,
    }
  }

  private toReadingDto(record: MeterReading): EnergyReadingDto {
    return {
      id: record.id,
      meterId: record.meterId,
      readingDate: record.readingDate,
      readingValue: record.readingValue,
      note: record.note,
      updatedAt: record.updatedAt.toISOString(),
      version: record.version,
    }
  }

  private toBillingDto(record: GasBillingPeriod): GasBillingPeriodDto {
    return {
      id: record.id,
      periodStart: record.periodStart,
      periodEnd: record.periodEnd,
      consumptionKwh: record.consumptionKwh,
      note: record.note,
      updatedAt: record.updatedAt.toISOString(),
      version: record.version,
    }
  }
}
