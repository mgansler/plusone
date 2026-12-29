import { Injectable, Logger, NotFoundException } from '@nestjs/common'

import { Activity, ActivityType, PrismaService, Route } from '@plusone/gpx-toolbox-persistence'
import { analyzeGpx, parseGpx, TrackPoint } from '@plusone/gpx-toolbox-utils'

import { CreateRouteDto, QueryRouteDto, UpdateRouteDto } from './dto/route.dto'
import { downsamplePolyline, parsePolyline } from './polyline.util'
import { routeFilterColumns } from './route-filter-columns.util'
import { extractGpxActivityType, extractGpxName } from './gpx-upload.util'

/** Nearby results draw many routes at once on the map; a coarse track per route is enough there */
const NEARBY_POLYLINE_MAX_POINTS = 300

/**
 * Internal route type with activities relation, used after querying.
 */
type RouteWithActivities = Omit<Route, 'polyline' | 'stats' | 'ratingTags'> & {
  activities: Array<Activity>
  polyline: unknown
  ratingTags: unknown
  stats: unknown
}

/**
 * Formatted route output for API responses (without relation data).
 */
type FormattedRouteBase = {
  id: string
  name: string
  description: string | null
  source: string
  status: string
  activityType: ActivityType | null
  ratingTags: unknown
  notes: string | null
  stats: unknown
  polyline: unknown
  createdAt: Date
  updatedAt: Date
}

/**
 * Formatted route output for API responses.
 */
type FormattedRoute = FormattedRouteBase & {
  activities: Array<{
    id: string
    riddenAt: Date
    duration: number | null
    avgHr: number | null
    maxHr: number | null
    notes: string | null
    weather: string | null
  }>
}

@Injectable()
export class RoutesService {
  private readonly logger = new Logger(RoutesService.name)

  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Import a GPX file: parse, compute stats, extract polyline, create route.
   */
  async importGpx(
    gpxContent: string,
    dto: CreateRouteDto,
    userId: string,
  ): Promise<{
    id: string
    name: string
    totalDistance: number
    elevationGain: number
    elevationLoss: number
    /** True if `skipDuplicate` was set and the returned route already existed */
    duplicate: boolean
  }> {
    const points = parseGpx(gpxContent)

    if (points.length === 0) {
      throw new Error('No track points found in GPX file')
    }

    // Compute stats using libs/gpx
    const overview = analyzeGpx(gpxContent)

    // Extract polyline for spatial queries
    const polyline: Array<{ lat: number; lng: number }> = points.map((p) => ({
      lat: p.latitude,
      lng: p.longitude,
    }))

    // Calculate elevation loss (not provided by analyzeGpx)
    const elevationLoss = this.calculateElevationLoss(points)

    // Use GPX filename as default if no name provided
    const name = dto.name || extractGpxName(gpxContent) || 'Unbenannte Route'

    const stats = {
      distance: overview.totalDistance,
      elevationGain: Math.round(overview.segments.reduce((sum, s) => sum + s.elevationGain, 0)),
      elevationLoss,
    }

    // Lets an import be repeated without piling up copies of the same route
    if (dto.skipDuplicate) {
      const existing = await this.prismaService.orm.Route.where({ userId, gpxContent }).select('id', 'name').first()
      if (existing) {
        this.logger.log(`Skipped "${name}", the same GPX content exists as route ${existing.id}`)
        return {
          id: existing.id,
          name: existing.name,
          totalDistance: stats.distance,
          elevationGain: stats.elevationGain,
          elevationLoss,
          duplicate: true,
        }
      }
    }

    // Create route in DB
    const route = await this.prismaService.orm.Route.create({
      name,
      description: dto.description,
      source: dto.source ?? 'manualImport',
      activityType: dto.activityType ?? extractGpxActivityType(gpxContent),
      gpxContent,
      polyline: { points: JSON.stringify(polyline) },
      ...routeFilterColumns(polyline, stats),
      stats,
      ratingTags: [],
      userId,
    })

    this.logger.log(`Imported route "${name}" with ${points.length} track points`)

    return {
      id: route.id,
      name: route.name,
      totalDistance: stats.distance,
      elevationGain: stats.elevationGain,
      elevationLoss,
      duplicate: false,
    }
  }

  /**
   * Get a route by ID with its activities relation.
   */
  async findById(id: string, userId: string): Promise<FormattedRoute> {
    const route = await this.prismaService.orm.Route.where({ id, userId })
      .include('activities', (activities) => activities.orderBy((activity) => activity.riddenAt.desc()))
      .first()

    if (!route) {
      throw new NotFoundException(`Route with ID ${id} not found`)
    }

    return this.formatRoute(route)
  }

  /**
   * Update a route.
   */
  async update(id: string, dto: UpdateRouteDto, userId: string): Promise<FormattedRoute> {
    const existing = await this.prismaService.orm.Route.where({ id, userId }).select('id').first()
    if (!existing) {
      throw new NotFoundException(`Route with ID ${id} not found`)
    }

    const route = await this.prismaService.orm.Route.where({ id, userId })
      .include('activities', (activities) => activities.orderBy((activity) => activity.riddenAt.desc()))
      .updateFirst(dto)
    if (!route) {
      throw new NotFoundException(`Route with ID ${id} not found`)
    }

    return this.formatRoute(route)
  }

  /**
   * Delete a route. Its activities are deleted with it (`onDelete: Cascade`).
   */
  async remove(id: string, userId: string): Promise<void> {
    const existing = await this.prismaService.orm.Route.where({ id, userId }).select('id').first()
    if (!existing) {
      throw new NotFoundException(`Route with ID ${id} not found`)
    }

    await this.prismaService.orm.Route.where({ id, userId }).deleteFirst()
    this.logger.log(`Deleted route ${id}`)
  }

  /** Delete all routes owned by a user; related activities are removed by the database cascade. */
  async removeAll(userId: string): Promise<number> {
    const deleted = await this.prismaService.orm.Route.where({ userId }).deleteAll()
    this.logger.log(`Deleted ${deleted.length} routes for user ${userId}`)
    return deleted.length
  }

  /**
   * Export a route as GPX XML.
   */
  async exportGpx(id: string, userId: string): Promise<string> {
    const route = await this.prismaService.orm.Route.where({ id, userId }).select('gpxContent', 'name').first()

    if (!route) {
      throw new NotFoundException(`Route with ID ${id} not found`)
    }

    return route.gpxContent
  }

  /**
   * Find routes with optional filters.
   * When latitude/longitude/radius are provided, filters by proximity.
   * QueryRouteDto filters (status, source, distance, elevation, sort, pagination) are always applied.
   * Uses Haversine distance to calculate distance from center to route midpoint.
   */
  async findNearby(
    latitude: number | null,
    longitude: number | null,
    radiusKm: number | null,
    query: QueryRouteDto,
    userId: string,
  ) {
    const {
      name,
      activityTypes,
      ratingTag,
      status,
      source,
      sortBy = 'createdAt',
      order = 'DESC',
      minDistance,
      maxDistance,
      minElevation,
      maxElevation,
      page = 1,
      limit = 50,
    } = query

    // Fetch owned routes and filter by optional enum fields in the database.
    const hasLocation = latitude != null && longitude != null && radiusKm != null
    let routeQuery = this.prismaService.orm.Route.where({ userId })
    if (status) {
      routeQuery = routeQuery.where({ status })
    }
    if (source) {
      routeQuery = routeQuery.where({ source })
    }
    const routes = await routeQuery.all()

    if (!hasLocation) {
      routes.sort((a, b) => {
        const aStats = this.parseJsonField(a.stats) as { distance?: number; elevationGain?: number }
        const bStats = this.parseJsonField(b.stats) as { distance?: number; elevationGain?: number }
        let comparison = 0
        switch (sortBy) {
          case 'name':
            comparison = a.name.localeCompare(b.name)
            break
          case 'distance':
            comparison = (aStats.distance ?? 0) - (bStats.distance ?? 0)
            break
          case 'elevationGain':
            comparison = (aStats.elevationGain ?? 0) - (bStats.elevationGain ?? 0)
            break
          case 'updatedAt':
            comparison = a.updatedAt.getTime() - b.updatedAt.getTime()
            break
          case 'createdAt':
            comparison = a.createdAt.getTime() - b.createdAt.getTime()
            break
        }
        return order === 'ASC' ? comparison : -comparison
      })
    }

    const results = routes
      .map((route) => {
        if (name && !route.name.toLowerCase().includes(name.toLowerCase())) return null
        if (activityTypes?.length && (route.activityType == null || !activityTypes.includes(route.activityType))) {
          return null
        }
        if (ratingTag) {
          const tags = this.parseJsonField(route.ratingTags)
          const queryTag = ratingTag.toLowerCase()
          if (
            !Array.isArray(tags) ||
            !tags.some((tag) => typeof tag === 'string' && tag.toLowerCase().includes(queryTag))
          ) {
            return null
          }
        }

        const polyline = parsePolyline(route.polyline)
        if (polyline.length === 0) return null

        // Apply distance/elevation filters from QueryRouteDto
        const stats = this.parseJsonField(route.stats) as { distance?: number; elevationGain?: number }
        const dist = stats.distance ?? 0
        const elev = stats.elevationGain ?? 0
        if (minDistance != null && dist < minDistance) return null
        if (maxDistance != null && dist > maxDistance) return null
        if (minElevation != null && elev < minElevation) return null
        if (maxElevation != null && elev > maxElevation) return null

        // Calculate distance if nearby search
        let distance = 0
        if (latitude != null && longitude != null) {
          const midIndex = Math.floor(polyline.length / 2)
          const midPoint = polyline[midIndex]
          distance = this.calculateHaversineDistance(latitude, longitude, midPoint.lat, midPoint.lng)
          if (radiusKm != null && distance > radiusKm * 1000) return null
        }

        return {
          id: route.id,
          name: route.name,
          distance: Math.round(distance),
          distanceKm: (distance / 1000).toFixed(2),
          status: route.status,
          source: route.source,
          activityType: route.activityType,
          stats: route.stats,
          polyline: downsamplePolyline(polyline, NEARBY_POLYLINE_MAX_POINTS),
          createdAt: route.createdAt.toISOString(),
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

    // Sort: by distance for nearby search, otherwise client-side for JSON-based sort fields
    if (hasLocation) {
      results.sort((a, b) => a.distance - b.distance)
    }

    const total = results.length
    const paginated = results.slice((page - 1) * limit, page * limit)

    return {
      items: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    }
  }

  private formatRoute(route: RouteWithActivities): FormattedRoute {
    return {
      id: route.id,
      name: route.name,
      description: route.description,
      source: route.source,
      status: route.status,
      activityType: route.activityType,
      ratingTags: typeof route.ratingTags === 'string' ? JSON.parse(route.ratingTags) : route.ratingTags,
      notes: route.notes,
      stats: typeof route.stats === 'string' ? JSON.parse(route.stats) : route.stats,
      polyline: parsePolyline(route.polyline),
      createdAt: route.createdAt,
      updatedAt: route.updatedAt,
      activities: route.activities,
    }
  }

  private parseJsonField(field: unknown): unknown {
    return typeof field === 'string' ? JSON.parse(field) : field
  }

  private calculateElevationLoss(points: Array<TrackPoint>): number {
    let loss = 0
    for (let i = 1; i < points.length; i++) {
      const diff = points[i - 1].elevation - points[i].elevation
      if (diff > 0) loss += diff
    }
    return Math.round(loss)
  }

  private calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6_371_000
    const toRad = (deg: number) => (deg * Math.PI) / 180

    const phi1 = toRad(lat1)
    const phi2 = toRad(lat2)
    const deltaPhi = toRad(lat2 - lat1)
    const deltaLambda = toRad(lon2 - lon1)

    const a = Math.sin(deltaPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2

    return R * 2 * Math.asin(Math.sqrt(a))
  }
}
