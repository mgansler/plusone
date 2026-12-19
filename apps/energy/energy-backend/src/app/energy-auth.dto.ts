import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsDefined, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator'

export class EnergyAuthStatusDto {
  @ApiProperty()
  configured!: boolean

  @ApiProperty()
  initialized!: boolean

  @ApiProperty()
  authenticated!: boolean
}

export class EnergyWebAuthnOptionsDto {
  @ApiProperty({ type: 'object', additionalProperties: true })
  options!: Record<string, unknown>
}

export class EnergyAuthResultDto {
  @ApiProperty()
  authenticated!: boolean

  @ApiPropertyOptional()
  recoveryCode?: string
}

export class EnergyLogoutResultDto {
  @ApiProperty({ enum: [false] })
  authenticated!: false
}

export class EnergyBootstrapStartDto {
  @ApiProperty({ minLength: 32, maxLength: 256 })
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  bootstrapCode!: string
}

export class EnergyRecoveryStartDto {
  @ApiProperty({ minLength: 32, maxLength: 128 })
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  recoveryCode!: string
}

export class EnergyPasskeyCredentialDto {
  @ApiProperty({ minLength: 1, maxLength: 4096 })
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  id!: string

  @ApiProperty({ minLength: 1, maxLength: 4096 })
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  rawId!: string

  @ApiProperty({ enum: ['public-key'] })
  @IsIn(['public-key'])
  type!: 'public-key'

  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  response!: Record<string, unknown>

  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  clientExtensionResults!: Record<string, unknown>

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  authenticatorAttachment?: string
}

export class EnergyPasskeyCredentialEnvelopeDto {
  @ApiProperty({ type: EnergyPasskeyCredentialDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => EnergyPasskeyCredentialDto)
  credential!: EnergyPasskeyCredentialDto
}
