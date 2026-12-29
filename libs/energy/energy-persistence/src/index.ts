export { PrismaService } from './lib/prisma.service'
export { PrismaModule } from './lib/prisma.module'
import type { Scalars } from '@prisma/orm-sqlite/components/runtime'

import type { Models } from './lib/contract/contract.d.js'

export type { Models }
export type EnergyAuthState = Scalars<Models.EnergyAuthState>
export type EnergyPasskey = Scalars<Models.EnergyPasskey>
export type EnergySession = Scalars<Models.EnergySession>
export type GasBillingPeriod = Scalars<Models.GasBillingPeriod>
export type Meter = Scalars<Models.Meter>
export type MeterReading = Scalars<Models.MeterReading>
export const EnergyType = { electricity: 'electricity', gas: 'gas' } as const
export type EnergyType = Models.Meter['energyType']
