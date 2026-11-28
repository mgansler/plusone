import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  useValidatedSunriseSunsetDataForTrailArea,
  useValidatedTrailsForTrailArea,
  useValidatedWeatherDataForTrailArea,
} from '@plusone/stgtrails-api-client'

import { DesktopView } from './desktop-view'
import { getUtcOffsetHours } from './get-utc-offset-hours'
import { groupByDay } from './group-by-day'
import { MobileView } from './mobile-view'
import { mightBeFreezing } from './svg/shared'
import { useIsDesktop } from './use-is-desktop'

type TrailAreaProps = {
  trailAreaId: number
  threshold?: number
  hours: number
  scrollToTrailAreaId?: number
  onConditionsScrollHandled: () => void
}

export function TrailArea({
  trailAreaId,
  threshold = 0.3,
  hours,
  scrollToTrailAreaId,
  onConditionsScrollHandled,
}: Readonly<TrailAreaProps>) {
  const { t } = useTranslation()
  const isDesktop = useIsDesktop()

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60_000) // Update every minute
    return () => clearInterval(interval)
  }, [])

  const { data: trails } = useValidatedTrailsForTrailArea(trailAreaId)
  const { data: sunriseSunset } = useValidatedSunriseSunsetDataForTrailArea({ trailAreaId, days: hours / 24 })
  const { data: weather } = useValidatedWeatherDataForTrailArea(
    { trailAreaId, hours, utcOffsetHours: getUtcOffsetHours() },
    {
      query: { refetchInterval: 30_000 },
    },
  )
  const groupedPerDay = useMemo(() => groupByDay(weather), [weather])

  useEffect(() => {
    if (scrollToTrailAreaId !== trailAreaId) {
      return
    }

    if (!window.matchMedia('(max-width: 720px)').matches) {
      onConditionsScrollHandled()
      return
    }

    const scrollTarget =
      document.querySelector('#trail-conditions .trail-dashboard-heading') ??
      document.getElementById('trail-conditions')
    if (!scrollTarget) {
      onConditionsScrollHandled()
      return
    }

    const scrollTop = Math.max(0, window.scrollY + scrollTarget.getBoundingClientRect().top - 12)
    const dashboard = document.querySelector<HTMLElement>('.dashboard-content')
    if (dashboard) {
      const requiredScrollSpace = scrollTop + window.innerHeight - document.documentElement.scrollHeight + 32
      if (requiredScrollSpace > 0) {
        const currentPadding = Number.parseFloat(window.getComputedStyle(dashboard).paddingBottom)
        dashboard.style.paddingBottom = `${currentPadding + requiredScrollSpace}px`
      }
    }

    window.scrollTo({
      top: scrollTop,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
    onConditionsScrollHandled()
  }, [onConditionsScrollHandled, scrollToTrailAreaId, trailAreaId])

  if (!weather || !sunriseSunset) {
    return (
      <section id="trail-conditions" className="trail-dashboard" aria-labelledby="conditions-title" aria-live="polite">
        <div className="trail-dashboard-heading">
          <div>
            <p className="eyebrow">{t(['app.conditionsEyebrow'])}</p>
            <h2 id="conditions-title">{t(['app.conditionsTitle'])}</h2>
          </div>
        </div>
        <div className="loading-card">
          <p>{t(['app.loading'])}</p>
        </div>
      </section>
    )
  }

  if (weather.length === 0) {
    return (
      <section id="trail-conditions" className="trail-dashboard empty-state" aria-live="polite">
        <span className="empty-icon" aria-hidden="true">
          ☁
        </span>
        <h2>{t(['app.conditionsTitle'])}</h2>
        <p>{t(['app.noData'])}</p>
      </section>
    )
  }

  const precipitationPast24h = weather.reduce(
    (previousValue, currentValue) => {
      const currentTs = new Date(currentValue.time)
      if (currentTs.valueOf() <= now && currentTs.valueOf() >= now - 24 * 60 * 60 * 1_000) {
        return {
          rain: previousValue.rain + currentValue.rain,
          snowfall: previousValue.snowfall + currentValue.snowfall,
        }
      }
      return previousValue
    },
    { rain: 0, snowfall: 0 },
  )

  return (
    <section id="trail-conditions" className="trail-dashboard" aria-labelledby="conditions-title">
      <div className="trail-dashboard-heading">
        <div>
          <p className="eyebrow">{t(['app.conditionsEyebrow'])}</p>
          <h2 id="conditions-title">{t(['app.conditionsTitle'])}</h2>
        </div>
        {Array.isArray(trails) && trails.length > 0 ? (
          <div className="trail-list-wrap">
            <span className="trail-list-label">{t(['app.trailsLabel'])}</span>
            <ul className="trail-list">
              {trails.map((trail) => (
                <li key={trail.id}>{trail.name}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="precipitation-grid" aria-label={t(['app.precipitationSummary'])}>
        <article className="metric-card rain-metric">
          <span className="metric-icon" aria-hidden="true">
            ☂
          </span>
          <div>
            <span className="metric-label">{t(['app.rainLabel'])}</span>
            <p>{t(['rainPast24h'], { amount: precipitationPast24h.rain.toFixed(1) })}</p>
          </div>
          <strong>
            {precipitationPast24h.rain.toFixed(1)} <small>{t(['app.rainUnit'])}</small>
          </strong>
        </article>
        {mightBeFreezing(weather) ? (
          <article className="metric-card snow-metric">
            <span className="metric-icon" aria-hidden="true">
              ❄
            </span>
            <div>
              <span className="metric-label">{t(['app.snowLabel'])}</span>
              <p>{t(['snowfallPast24h'], { amount: precipitationPast24h.snowfall.toFixed(1) })}</p>
            </div>
            <strong>
              {precipitationPast24h.snowfall.toFixed(1)} <small>{t(['app.snowUnit'])}</small>
            </strong>
          </article>
        ) : null}
      </div>

      <section className="chart-card" aria-label={t(['app.chartTitle'])}>
        <div className="chart-card-heading">
          <div>
            <p className="eyebrow">{t(['app.hourlyEyebrow'])}</p>
            <h3>{t(['app.chartTitle'])}</h3>
          </div>
          <span className="chart-period">{t(['app.chartLegend'])}</span>
        </div>
        {isDesktop ? (
          <DesktopView threshold={threshold} weather={weather} sunriseSunset={sunriseSunset} key={weather.length} />
        ) : (
          <MobileView threshold={threshold} weather={groupedPerDay} sunriseSunset={sunriseSunset} />
        )}
      </section>
    </section>
  )
}
