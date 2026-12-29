/**
 * Test double for a Prisma 8 `PrismaService` that forwards the query-builder calls (`orm.Model.where(...).first()`)
 * to delegates written in the Prisma 7 style (`model: { findFirst: vi.fn() }`). Specs keep asserting on the familiar
 * Prisma 7 call shapes while the services use the Prisma 8 API.
 */

import { vi } from 'vitest'

type Delegate = Record<string, unknown>
type Delegates = Record<string, unknown>

type QueryState = {
  where: Record<string, unknown>
  include: Record<string, unknown>
  select?: Record<string, boolean>
  orderBy: Array<Record<string, unknown>>
  take?: number
  skip?: number
}

type UpsertInput = { create: unknown; update: unknown; conflictOn?: Array<string> }

export type PrismaOrmMockOptions = {
  /**
   * Fields that identify a single row. `first()` calls `findUnique` when the filter names one of them (or all fields
   * of an entry given as an array), and `findFirst` otherwise. Defaults to `id`.
   */
  uniqueFields?: ReadonlyArray<string | ReadonlyArray<string>>
  /** Delegates that replace the given ones inside `db.transaction(...)`, to tell transactional writes apart. */
  transactionDelegates?: Delegates
}

function invoke(delegate: Delegate, method: string, args: Array<unknown>) {
  const operation = delegate[method]
  return typeof operation === 'function' ? operation(...args) : Promise.resolve(null)
}

function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025'
}

function nullWhenNotFound(result: unknown): Promise<unknown> {
  return Promise.resolve(result).catch((error: unknown) => {
    if (isRecordNotFound(error)) return null
    throw error
  })
}

function whereFilter(filter: unknown): Record<string, unknown> {
  if (typeof filter !== 'function') {
    return (filter ?? {}) as Record<string, unknown>
  }

  const fields = new Proxy(
    {},
    {
      get: (_target, field: string) =>
        new Proxy(() => undefined, {
          get: (_field, operator: string) => (value: unknown) => ({ [field]: { [operator]: value } }),
        }),
    },
  )
  return (filter as (fields: unknown) => Record<string, unknown>)(fields)
}

function orderByFields(order: unknown): Array<Record<string, unknown>> {
  if (typeof order !== 'function') {
    return Array.isArray(order) ? order : [order as Record<string, unknown>]
  }

  const fields = new Proxy(
    {},
    {
      get: (_target, field: string) => ({
        asc: () => ({ [field]: 'asc' }),
        desc: () => ({ [field]: 'desc' }),
      }),
    },
  )
  const result = (order as (fields: unknown) => Record<string, unknown> | Array<Record<string, unknown>>)(fields)
  return Array.isArray(result) ? result : [result]
}

function namesUniqueRow(where: Record<string, unknown>, uniqueFields: PrismaOrmMockOptions['uniqueFields']): boolean {
  return (uniqueFields ?? ['id']).some((entry) =>
    typeof entry === 'string' ? where[entry] !== undefined : entry.every((field) => where[field] !== undefined),
  )
}

function createQuery(delegate: Delegate, options: PrismaOrmMockOptions) {
  const state: QueryState = { where: {}, include: {}, orderBy: [] }
  const selection = () => (state.select ? { select: state.select } : {})
  const inclusion = () => (Object.keys(state.include).length > 0 ? { include: state.include } : {})

  const query = {
    where(filter: unknown) {
      state.where = { ...state.where, ...whereFilter(filter) }
      return query
    },
    with(callback: (query: unknown) => unknown) {
      callback(query)
      return query
    },
    include(relation: string, callback?: (query: unknown) => unknown) {
      state.include[relation] = true
      callback?.(createCollection({}, options))
      return query
    },
    select(...fields: Array<string>) {
      state.select = Object.fromEntries(fields.map((field) => [field, true]))
      return query
    },
    orderBy(order: unknown) {
      state.orderBy.push(...orderByFields(order))
      return query
    },
    cursor() {
      return query
    },
    limit(take: number) {
      state.take = take
      return query
    },
    offset(skip: number) {
      state.skip = skip
      return query
    },
    all() {
      return invoke(delegate, 'findMany', [
        {
          where: state.where,
          ...selection(),
          ...inclusion(),
          ...(state.orderBy.length > 0 && { orderBy: state.orderBy }),
          ...(state.take !== undefined && { take: state.take }),
          ...(state.skip !== undefined && { skip: state.skip }),
        },
      ])
    },
    first() {
      const method = namesUniqueRow(state.where, options.uniqueFields) ? 'findUnique' : 'findFirst'
      return invoke(delegate, method, [{ where: state.where, ...selection() }])
    },
    firstOrThrow() {
      const method = typeof delegate['findUniqueOrThrow'] === 'function' ? 'findUniqueOrThrow' : 'findUnique'
      return invoke(delegate, method, [{ where: state.where, ...selection() }])
    },
    create(data: unknown) {
      return invoke(delegate, 'create', [{ data, ...inclusion() }])
    },
    createAll(data: Array<unknown>) {
      return invoke(delegate, 'createMany', [{ data }])
    },
    updateFirst(data: unknown) {
      return nullWhenNotFound(invoke(delegate, 'update', [{ where: state.where, data }]))
    },
    updateAll(data: unknown) {
      return invoke(delegate, 'updateMany', [{ where: state.where, data }])
    },
    deleteFirst() {
      return nullWhenNotFound(invoke(delegate, 'delete', [{ where: state.where }]))
    },
    async deleteAll() {
      const result = (await invoke(delegate, 'deleteMany', [{ where: state.where }])) as { count?: number } | null
      return Array.from({ length: result?.count ?? 0 }, () => ({}))
    },
    async aggregate() {
      return { count: await invoke(delegate, 'count', [{ where: state.where }]) }
    },
    upsert(input: UpsertInput) {
      const where = Object.fromEntries(
        (input.conflictOn ?? ['id']).map((field) => [field, (input.create as Delegate)[field]]),
      )
      return invoke(delegate, 'upsert', [{ where, create: input.create, update: input.update }])
    },
  }

  return query
}

/** A model collection: every call starts a fresh query, as `orm.Model` does. */
function createCollection(delegate: Delegate, options: PrismaOrmMockOptions) {
  const fresh = () => createQuery(delegate, options)
  return {
    ...fresh(),
    where: (filter: unknown) => fresh().where(filter),
    orderBy: (order: unknown) => fresh().orderBy(order),
    select: (...fields: Array<string>) => fresh().select(...fields),
    include: (relation: string, callback?: (query: unknown) => unknown) => fresh().include(relation, callback),
    all: () => fresh().all(),
    first: () => fresh().first(),
    firstOrThrow: () => fresh().firstOrThrow(),
    aggregate: () => fresh().aggregate(),
    create: (data: unknown) => fresh().create(data),
    createAll: (data: Array<unknown>) => fresh().createAll(data),
    updateFirst: (data: unknown) => fresh().updateFirst(data),
    updateAll: (data: unknown) => fresh().updateAll(data),
    deleteFirst: () => fresh().deleteFirst(),
    deleteAll: () => fresh().deleteAll(),
    upsert: (input: UpsertInput) => fresh().upsert(input),
  }
}

/** `PaperPortfolioSnapshot` → `paperPortfolioSnapshot`, the name Prisma 7 gave a model's delegate. */
function delegateName(model: string): string {
  return `${model.charAt(0).toLowerCase()}${model.slice(1)}`
}

/**
 * Creates the mock. Pass the application's `PrismaService` class so the result is typed as it, and is still typed as
 * the given delegates, so specs can hand it to the services under test without a cast and assert on the delegates.
 * Only the query-builder surface described above is implemented.
 *
 * @example
 * const prisma = createPrismaOrmMock(PrismaService, { trail: { findFirst: vi.fn().mockResolvedValue(trail) } })
 * const service = new TrailService(prisma)
 * expect(prisma.trail.findFirst).toHaveBeenCalledWith({ where: { id: 1 } })
 * expect(prisma.db.transaction).toHaveBeenCalledTimes(1)
 */
export function createPrismaOrmMock<TService, TDelegates extends Delegates>(
  _service: abstract new (...args: never) => TService,
  delegates: TDelegates,
  options: PrismaOrmMockOptions = {},
): TService & TDelegates {
  const orm = createOrm(delegates, options)
  const transactionOrm = options.transactionDelegates
    ? createOrm({ ...delegates, ...options.transactionDelegates }, options)
    : orm

  const mock = {
    ...delegates,
    orm,
    db: {
      transaction: vi.fn((callback: (transaction: { orm: object }) => unknown) => callback({ orm: transactionOrm })),
    },
  }
  return mock as unknown as TService & TDelegates
}

function createOrm(delegates: Delegates, options: PrismaOrmMockOptions): object {
  const collections = new Map<string, ReturnType<typeof createCollection>>()
  return new Proxy(
    {},
    {
      get: (_target, model) => {
        if (typeof model !== 'string') return undefined
        let collection = collections.get(model)
        if (!collection) {
          collection = createCollection((delegates[delegateName(model)] ?? {}) as Delegate, options)
          collections.set(model, collection)
        }
        return collection
      },
    },
  )
}
