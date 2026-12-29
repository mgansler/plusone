import { Injectable } from '@nestjs/common'

import { PrismaService, User } from '@plusone/feeds-persistence'

import { UserResponseDto } from '../authentication/authentication.dto'

@Injectable()
export class UserService {
  constructor(private readonly prismaService: PrismaService) {}

  async getAll(): Promise<Array<UserResponseDto>> {
    return this.prismaService.orm.public.User.select('id', 'username', 'email', 'isAdmin').all()
  }

  async getUser(id: User['id']): Promise<UserResponseDto> {
    return this.prismaService.orm.public.User.whereUnique({ id })
      .select('id', 'username', 'email', 'isAdmin')
      .firstOrThrow()
  }

  async deleteUser(userId: User['id']): Promise<void> {
    await this.prismaService.db.transaction(async (tx) => {
      await tx.orm.public.UserArticle.where({ userId }).deleteAll()
      await tx.orm.public.UserFeed.where({ userId }).deleteAll()
      await tx.orm.public.User.whereUnique({ id: userId }).deleteFirst()
    })
  }
}
