import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import {
  getGetSunriseSunsetForTrailAreaQueryKey,
  getGetTrailsOfAreaQueryKey,
  getGetWeatherDataForTrailAreaQueryKey,
} from '@plusone/stgtrails-api-client'
import type { WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

import { getUtcOffsetHours } from './get-utc-offset-hours'
import { TrailArea } from './trail-area'

describe('TrailArea', () => {
  const fixedNow = new Date(2025, 0, 2, 12)

  beforeEach(() => cy.clock(fixedNow.getTime()))

  const mountTrailArea = (soilTemperature0cm: number) => {
    const trailAreaId = 1
    const hours = 24
    const now = fixedNow.getTime()
    const weather: Array<WeatherDataResponseDto> = Array.from({ length: 24 }, (_, index) => ({
      time: new Date(now - (23 - index) * 60 * 60 * 1_000).toISOString(),
      temperature2m: 8,
      rain: 0,
      snowfall: 0.1,
      soilMoisture0To1cm: 0.3,
      soilMoisture1To3cm: 0.3,
      soilMoisture3To9cm: 0.3,
      soilMoisture9To27cm: 0.3,
      soilTemperature0cm,
      soilTemperature6cm: soilTemperature0cm,
      windGusts10m: 0,
    }))
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 0, refetchOnWindowFocus: false, staleTime: Infinity } },
    })

    queryClient.setQueryData(getGetTrailsOfAreaQueryKey(trailAreaId), [])
    queryClient.setQueryData(getGetSunriseSunsetForTrailAreaQueryKey({ trailAreaId, days: 1 }), [])
    queryClient.setQueryData(
      getGetWeatherDataForTrailAreaQueryKey({ trailAreaId, hours, utcOffsetHours: getUtcOffsetHours() }),
      weather,
    )

    cy.mount(
      <QueryClientProvider client={queryClient}>
        <TrailArea trailAreaId={trailAreaId} hours={hours} onConditionsScrollHandled={() => undefined} />
      </QueryClientProvider>,
    )
  }

  it('hides the snowfall metric at the 5°C soil-temperature threshold', () => {
    mountTrailArea(5)

    cy.get('.rain-metric').should('be.visible')
    cy.get('.snow-metric').should('not.exist')
  })

  it('shows the snowfall metric when soil temperature is below 5°C', () => {
    mountTrailArea(4.9)

    cy.get('.snow-metric').should('be.visible')
  })
})
