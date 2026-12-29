export { PrismaService } from './lib/prisma.service'
export { PrismaModule } from './lib/prisma.module'
export { isUniqueConstraintError } from './lib/errors'
import type { Scalars } from '@prisma/orm-sqlite/components/runtime'

import type { Models } from './lib/contract/contract.d.js'

export type { Models }
export type AccessPassword = Scalars<Models.AccessPassword>
export type CareEntry = Scalars<Models.CareEntry>
export type CareNeed = Scalars<Models.CareNeed>
export type CareNeedCategory = Scalars<Models.CareNeedCategory>
export type Session = Scalars<Models.Session>
export type SweepPause = Scalars<Models.SweepPause>
export type SweepSettings = Scalars<Models.SweepSettings>
export type Trail = Scalars<Models.Trail>
export type TrailAlias = Scalars<Models.TrailAlias>
export type TrailArea = Scalars<Models.TrailArea>
export type TrailReport = Scalars<Models.TrailReport>
export const Role = { USER: 'USER', ADMIN: 'ADMIN', CARE_TEAM: 'CARE_TEAM' } as const
export type Role = Models.Session['role']
export const CareType = {
  SWEPT: 'SWEPT',
  CUT_BACK: 'CUT_BACK',
  REPAIR: 'REPAIR',
  INSPECTION: 'INSPECTION',
  FALLEN_TREE: 'FALLEN_TREE',
  BRANCH_IN_TRAIL: 'BRANCH_IN_TRAIL',
} as const
export type CareType = Models.CareEntry['type']
export const TrailCondition = {
  CLEAR: 'CLEAR',
  PASSABLE_OBSTRUCTION: 'PASSABLE_OBSTRUCTION',
  DANGEROUS_OBSTRUCTION: 'DANGEROUS_OBSTRUCTION',
} as const
export type TrailCondition = Models.TrailReport['condition']

export type PrismaEnv = {
  TRAILCARE_DATABASE_URL: string
}
