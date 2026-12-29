export { PrismaService } from './lib/prisma.service'
export { PrismaModule } from './lib/prisma.module'
import type { Scalars } from '@prisma/orm-sqlite/components/runtime'

import type { Models } from './lib/contract/contract.d.js'

export type { Models }
export type Trail = Scalars<Models.Trail>
export type TrailArea = Scalars<Models.TrailArea>
export type SunriseSunset = Scalars<Models.SunriseSunset>
export type WeatherData = Scalars<Models.WeatherData>

export type PrismaEnv = {
  STGTRAILS_DATABASE_URL: string
}
