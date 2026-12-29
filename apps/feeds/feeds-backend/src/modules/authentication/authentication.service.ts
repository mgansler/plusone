import { HttpException, HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { compare, hash } from 'bcrypt'

import { isUniqueConstraintError, PrismaService, User } from '@plusone/feeds-persistence'

import { Config } from '../../app/config'

import { LoginResponseDto, UserRegistrationDto } from './authentication.dto'
import { TokenPayload } from './jwt.strategy'
import { Role } from './roles.guard'

@Injectable()
export class AuthenticationService implements OnModuleInit {
  private readonly logger = new Logger(AuthenticationService.name)

  constructor(
    private readonly prismaService: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<Config, true>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.createRootUser()
  }

  async login(user: User): Promise<LoginResponseDto> {
    const payload: TokenPayload = {
      username: user.username,
      isAdmin: user.isAdmin,
      roles: user.isAdmin ? [Role.Admin] : [Role.User],
      id: user.id,
    }
    return {
      access_token: this.jwtService.sign(payload, {
        secret: this.configService.get('JWT_ACCESS_TOKEN_SECRET'),
        expiresIn: this.configService.get('JWT_ACCESS_TOKEN_EXPIRATION_TIME'),
      }),
      refresh_token: await this.createRefreshToken(user),
    }
  }

  async logout(user: User) {
    await this.prismaService.orm.public.User.whereUnique({ id: user.id }).updateFirst({ refreshToken: null })
  }

  async register(userRegistrationDto: UserRegistrationDto): Promise<Omit<User, 'password' | 'refreshToken'>> {
    try {
      return await this.prismaService.orm.public.User.select('username', 'email', 'id', 'isAdmin').create({
        ...userRegistrationDto,
        password: await hash(userRegistrationDto.password, 10),
      })
    } catch (e) {
      if (isUniqueConstraintError(e)) {
        this.logger.warn(`Registration failed, user with username '${userRegistrationDto.username}' already exists.`)
        throw new HttpException(`User '${userRegistrationDto.username}' already exists`, HttpStatus.CONFLICT)
      }
      this.logger.error(e)
      throw new HttpException('Internal Server Error', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  async validateUsernamePassword(username: string, enteredPassword: string): Promise<Omit<User, 'password'> | null> {
    const user = await this.prismaService.orm.public.User.where({ username })
      .select('id', 'username', 'email', 'isAdmin', 'password', 'refreshToken')
      .firstOrThrow()
    const { password, ...rest } = user
    if (await compare(enteredPassword, password)) {
      return rest
    }

    return null
  }

  async validateRefreshToken(refreshToken: string, userId: string): Promise<Omit<User, 'password'> | undefined> {
    const user = await this.prismaService.orm.public.User.whereUnique({ id: userId })
      .select('id', 'username', 'email', 'isAdmin', 'refreshToken')
      .firstOrThrow()

    if (user.refreshToken) {
      const refreshTokenIsValid = await compare(refreshToken, user.refreshToken)

      if (refreshTokenIsValid) {
        return user
      }
    }
  }

  private async createRefreshToken(user: User): Promise<string> {
    const refreshToken = this.jwtService.sign(
      { id: user.id },
      {
        secret: this.configService.get('JWT_REFRESH_TOKEN_SECRET'),
        expiresIn: this.configService.get('JWT_REFRESH_TOKEN_EXPIRATION_TIME'),
      },
    )

    await this.prismaService.orm.public.User.whereUnique({ id: user.id }).updateFirst({
      refreshToken: await hash(refreshToken, 10),
    })

    return refreshToken
  }

  private async createRootUser() {
    const username = this.configService.get('ADMIN_USER')
    const password = this.configService.get('ADMIN_PASSWORD')

    if (await this.prismaService.orm.public.User.where({ username }).select('id').first()) {
      this.logger.log('Admin user already exists, skipping creation.')
    } else {
      this.logger.log(`Admin user does not exist, creating account '${username}'`)
      await this.prismaService.orm.public.User.create({
        username,
        password: await hash(password, 10),
        isAdmin: true,
      })
    }
  }
}
