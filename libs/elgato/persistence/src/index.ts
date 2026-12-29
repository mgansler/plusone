export { PrismaService } from './lib/prisma.service'
export { PrismaModule } from './lib/prisma.module'
export { isStructuredError } from '@prisma/orm-sqlite/runtime'
import type { Scalars } from '@prisma/orm-sqlite/components/runtime'

import type { Models } from './lib/contract/contract.d.js'

export type { Models }
export type Color = Scalars<Models.Color>
export type Command = Scalars<Models.Command>
export type CommandAction = Scalars<Models.CommandAction>
export type Device = Scalars<Models.Device>
export type DiscoveredDevice = Scalars<Models.DiscoveredDevice>
export type Location = Scalars<Models.Location>
export const DeviceType = { RingLight: 'RingLight', LightStrip: 'LightStrip', Unknown: 'Unknown' } as const
export type DeviceType = Scalars<Models.Device>['type']

export type PrismaEnv = {
  ELGATO_DATABASE_URL: string
}
