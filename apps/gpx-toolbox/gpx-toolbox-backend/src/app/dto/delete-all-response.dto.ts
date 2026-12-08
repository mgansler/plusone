import { ApiProperty } from '@nestjs/swagger'

export class DeleteAllResponseDto {
  @ApiProperty({ description: 'Number of deleted records' })
  deletedCount: number
}
