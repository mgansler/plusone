import { configSchema } from './config'

describe('configSchema', () => {
  const requiredConfig = { TRAILCARE_DATABASE_URL: 'file:./dummy.db' }

  it('defaults the admin activity page size to 20', () => {
    expect(configSchema.parse(requiredConfig).TRAILCARE_ADMIN_ACTIVITY_PAGE_SIZE).toBe(20)
  })

  it('accepts a configured admin activity page size', () => {
    expect(
      configSchema.parse({ ...requiredConfig, TRAILCARE_ADMIN_ACTIVITY_PAGE_SIZE: '5' })
        .TRAILCARE_ADMIN_ACTIVITY_PAGE_SIZE,
    ).toBe(5)
  })

  it('rejects non-positive admin activity page sizes', () => {
    expect(configSchema.safeParse({ ...requiredConfig, TRAILCARE_ADMIN_ACTIVITY_PAGE_SIZE: '0' }).success).toBe(false)
  })
})
