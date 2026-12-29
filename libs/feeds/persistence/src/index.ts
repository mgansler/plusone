export { PrismaService } from './lib/prisma.service'
export { PrismaModule } from './lib/prisma.module'
export { isUniqueConstraintError } from './lib/errors'
import type { Scalars } from '@prisma/orm-postgres/components/runtime'

import type { Models } from './lib/contract/contract.d.js'

export type { Models }
export type Article = Scalars<Models.public_Article>
export type Feed = Scalars<Models.public_Feed>
export type RecentlyRead = Scalars<Models.public_RecentlyRead>
export type User = Scalars<Models.public_User>
export type UserArticle = Scalars<Models.public_UserArticle>
export type UserFeed = Scalars<Models.public_UserFeed>
export type UserTag = Scalars<Models.public_UserTag>
export const IdentityProvider = { google: 'google' } as const
export type IdentityProvider = (typeof IdentityProvider)[keyof typeof IdentityProvider]

export type PrismaEnv = {
  FEEDS_DATABASE_URL: string
}
