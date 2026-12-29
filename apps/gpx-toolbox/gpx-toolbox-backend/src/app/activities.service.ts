import { Injectable, Logger, NotFoundException } from '@nestjs/common'

import { PrismaService } from '@plusone/gpx-toolbox-persistence'

import { QueryActivityDto, UpdateActivityDto } from './dto/activity.dto'
import { filterAndSortActivities } from './activity-list-query.util'
import { ActivityWithRouteResponse, formatActivityWithRoute, PaginatedResponse } from './activity-response.util'

@Injectable()
export class ActivitiesService {
  private readonly logger = new Logger(ActivitiesService.name)

  constructor(private readonly prisma: PrismaService) {}

  /**
   * List all activities across all routes with optional date range filters and pagination.
   */
  async findAll(query: QueryActivityDto, userId: string): Promise<PaginatedResponse<ActivityWithRouteResponse>> {
    const { page = 1, limit = 50 } = query

    const all = filterAndSortActivities(await this.prisma.orm.Activity.where({ userId }).include('route').all(), query)

    const total = all.length
    const paginated = all.slice((page - 1) * limit, page * limit)

    return {
      items: paginated.map((f) => formatActivityWithRoute(f)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    }
  }

  /**
   * Get a single activity by ID, including route info.
   */
  async findOne(id: string, userId: string): Promise<ActivityWithRouteResponse> {
    const activity = await this.prisma.orm.Activity.where({ id, userId }).include('route').first()

    if (!activity) {
      throw new NotFoundException(`Activity with ID ${id} not found`)
    }

    return formatActivityWithRoute(activity)
  }

  /**
   * Update an activity.
   */
  async update(id: string, dto: UpdateActivityDto, userId: string): Promise<ActivityWithRouteResponse> {
    const existing = await this.prisma.orm.Activity.where({ id, userId }).select('id').first()
    if (!existing) {
      throw new NotFoundException(`Activity with ID ${id} not found`)
    }

    const activity = await this.prisma.orm.Activity.where({ id, userId })
      .include('route')
      .updateFirst({ ...dto, riddenAt: dto.riddenAt ? new Date(dto.riddenAt) : undefined })
    if (!activity) {
      throw new NotFoundException(`Activity with ID ${id} not found`)
    }

    this.logger.log(`Updated activity #${id}`)
    return formatActivityWithRoute(activity)
  }

  /**
   * Delete an activity.
   */
  async remove(id: string, userId: string): Promise<void> {
    const existing = await this.prisma.orm.Activity.where({ id, userId }).first()
    if (!existing) {
      throw new NotFoundException(`Activity with ID ${id} not found`)
    }

    await this.prisma.orm.Activity.where({ id, userId }).deleteFirst()
    this.logger.log(`Deleted activity #${id}`)
  }

  /** Delete all activities owned by a user, leaving their routes intact. */
  async removeAll(userId: string): Promise<number> {
    const deleted = await this.prisma.orm.Activity.where({ userId }).deleteAll()
    this.logger.log(`Deleted ${deleted.length} activities for user ${userId}`)
    return deleted.length
  }
}
