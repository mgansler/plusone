export { PrismaService } from './lib/prisma.service'
export { PrismaModule } from './lib/prisma.module'
import type { Scalars } from '@prisma/orm-sqlite/components/runtime'

import type { Models } from './lib/contract/contract.d.js'

export type { Models }
export type Activity = Scalars<Models.Activity>
export type Identity = Scalars<Models.Identity>
export type Route = Scalars<Models.Route>
export type StravaConnection = Scalars<Models.StravaConnection>
export type User = Scalars<Models.User>
export type ActivityType = NonNullable<Models.Activity['activityType']>
export type IdentityProvider = Models.Identity['provider']
export type RouteSource = Models.Route['source']
export type RouteStatus = Models.Route['status']
export const IdentityProvider = { google: 'google' } as const
export const RouteSource = {
  stravaRoute: 'stravaRoute',
  stravaActivity: 'stravaActivity',
  manualImport: 'manualImport',
} as const
export const RouteStatus = { planned: 'planned', ridden: 'ridden', foundOnline: 'foundOnline' } as const
export const ActivityType = {
  AlpineSki: 'AlpineSki',
  BackcountrySki: 'BackcountrySki',
  Canoeing: 'Canoeing',
  Crossfit: 'Crossfit',
  EBikeRide: 'EBikeRide',
  Elliptical: 'Elliptical',
  Golf: 'Golf',
  Handcycle: 'Handcycle',
  Hike: 'Hike',
  IceSkate: 'IceSkate',
  InlineSkate: 'InlineSkate',
  Kayaking: 'Kayaking',
  Kitesurf: 'Kitesurf',
  NordicSki: 'NordicSki',
  Ride: 'Ride',
  RockClimbing: 'RockClimbing',
  RollerSki: 'RollerSki',
  Rowing: 'Rowing',
  Run: 'Run',
  Sail: 'Sail',
  Skateboard: 'Skateboard',
  Snowboard: 'Snowboard',
  Snowshoe: 'Snowshoe',
  Soccer: 'Soccer',
  StairStepper: 'StairStepper',
  StandUpPaddling: 'StandUpPaddling',
  Surfing: 'Surfing',
  Swim: 'Swim',
  Velomobile: 'Velomobile',
  VirtualRide: 'VirtualRide',
  VirtualRun: 'VirtualRun',
  Walk: 'Walk',
  WeightTraining: 'WeightTraining',
  Wheelchair: 'Wheelchair',
  Windsurf: 'Windsurf',
  Workout: 'Workout',
  Yoga: 'Yoga',
} as const

export type PrismaEnv = {
  GPX_TOOLBOX_DATABASE_URL: string
}
