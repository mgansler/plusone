import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

import { CareNeedCategory, PrismaService } from '@plusone/trailcare-persistence'

import { CareNeedCategoryDto, CreateCareNeedCategoryDto, UpdateCareNeedCategoryDto } from './dto/care-need-category.dto'

@Injectable()
export class CareNeedCategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<Array<CareNeedCategoryDto>> {
    const categories = await this.prisma.orm.CareNeedCategory.where({ deletedAt: null })
      .orderBy((category) => category.name.asc())
      .all()
    return categories.map(toDto)
  }

  async listAll(): Promise<Array<CareNeedCategoryDto>> {
    const categories = await this.prisma.orm.CareNeedCategory.orderBy((category) => category.name.asc()).all()
    return categories.map(toDto)
  }

  async create(input: CreateCareNeedCategoryDto): Promise<CareNeedCategoryDto> {
    const existing = await this.prisma.orm.CareNeedCategory.where({ name: input.name }).first()
    if (existing && !existing.deletedAt) {
      throw new BadRequestException(`Kategorie "${input.name}" existiert bereits`)
    }

    const category = await this.prisma.orm.CareNeedCategory.create({
      name: input.name,
      description: input.description || null,
    })
    return toDto(category)
  }

  async update(id: number, input: UpdateCareNeedCategoryDto): Promise<CareNeedCategoryDto> {
    const existing = await this.prisma.orm.CareNeedCategory.where({ id }).first()
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Kategorie nicht gefunden')
    }

    const data: { name?: string; description?: string | null } = {}
    if (input.name !== undefined) {
      const duplicate = await this.prisma.orm.CareNeedCategory.where({ name: input.name }).first()
      if (duplicate && duplicate.id !== id && !duplicate.deletedAt) {
        throw new BadRequestException(`Kategorie "${input.name}" existiert bereits`)
      }
      data.name = input.name
    }
    if (input.description !== undefined) {
      data.description = input.description || null
    }

    const category = await this.prisma.orm.CareNeedCategory.where({ id }).updateFirst(data)
    if (!category) {
      throw new NotFoundException('Kategorie nicht gefunden')
    }
    return toDto(category)
  }

  async softDelete(id: number) {
    const existing = await this.prisma.orm.CareNeedCategory.where({ id }).first()
    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Kategorie nicht gefunden')
    }

    await this.prisma.orm.CareNeedCategory.where({ id }).updateFirst({ deletedAt: new Date() })
  }
}

function toDto(category: CareNeedCategory): CareNeedCategoryDto {
  return {
    id: category.id,
    name: category.name,
    description: category.description ?? undefined,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  }
}
