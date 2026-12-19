import { describe, expect, it } from 'vitest'

import { HealthController } from './health.controller'

describe('HealthController', () => {
  it('reports the API as available', () => {
    expect(new HealthController().getHealthStatus()).toEqual({ status: 'ok' })
  })
})
