import type { TFunction } from 'i18next'

import type { SunriseSunsetResponseDto, WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

// @ts-expect-error global var
export const getChartWidth = (isDesktop: boolean) => (isDesktop ? 980 : window.__stgtrails.svgWidth)
// @ts-expect-error global var
export const getChartHeight = (isDesktop: boolean) => (isDesktop ? 660 : window.__stgtrails.svgHeight)

export const WEEKDAYS = [
  'svg.weekdays.sunday',
  'svg.weekdays.monday',
  'svg.weekdays.tuesday',
  'svg.weekdays.wednesday',
  'svg.weekdays.thursday',
  'svg.weekdays.friday',
  'svg.weekdays.saturday',
]

export const CHART_COLORS = {
  moisture: '#3f7f74',
  moistureThreshold: '#91a99f',
  soilTemperature: '#b87556',
  temperatureThreshold: '#c4a18c',
  rain: '#568da4',
  selectedRain: '#34758d',
  snowfall: '#c1dce5',
  selectedSnowfall: '#8db9c8',
  now: '#82919a',
  slider: '#54796f',
} as const

export function isReferenceMarkerTime(timestamp: string): boolean {
  const hour = new Date(timestamp).getHours()
  return hour === 6 || hour === 12 || hour === 18
}

export function getXForTimestamp(ts: number, weather: Array<WeatherDataResponseDto>, isDesktop: boolean): number {
  const firstTs = new Date(weather[0].time)
  const lastTs = new Date(weather[weather.length - 1].time)

  const end = lastTs.valueOf() - firstTs.valueOf()
  const now = ts - firstTs.valueOf()

  return (getChartWidth(isDesktop) / end) * now
}

export function getSunsetString(
  t: TFunction,
  date: Date,
  sunriseSunsetData: Array<SunriseSunsetResponseDto>,
  locale: string,
): string {
  const sunriseSunsetForDay = sunriseSunsetData.find(
    (sunriseSunsetResponse) =>
      sunriseSunsetResponse.date ===
      `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`,
  )
  return sunriseSunsetForDay
    ? t(['svg.sunset'], {
        time: new Date(sunriseSunsetForDay.sunset).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
      })
    : ''
}

export function mightBeFreezing(weather: Array<WeatherDataResponseDto>) {
  return Math.min(...weather.map((w) => w.soilTemperature0cm)) < 5
}
