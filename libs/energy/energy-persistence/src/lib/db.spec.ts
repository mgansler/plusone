import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createDb } from './db'

describe('createDb', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects non-SQLite database URLs', () => {
    expect(() => createDb('postgres://localhost/energy')).toThrow(
      "Invalid environment variable 'ENERGY_DATABASE_URL': must start with 'file:'",
    )
  })
})
