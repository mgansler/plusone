import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

import { useIsDesktop } from '../use-is-desktop'

import { FROSTED_GLASS_FILTER_ID } from './frosted-glass-filter'
import { getChartHeight, getChartWidth, getXForTimestamp } from './shared'

function scalePrecipitation(amount: number): number {
  return Math.min(1, Math.log10(amount + 1) * 1.1)
}

const TOOLTIP_WIDTH = 140

type RainPerHourProps = {
  weather: Array<WeatherDataResponseDto>
  sliderIndex: number
}
export function RainPerHour({ weather, sliderIndex }: Readonly<RainPerHourProps>) {
  const { t } = useTranslation()
  const isDesktop = useIsDesktop()
  const chartWidth = getChartWidth(isDesktop)
  const tooltipX = Math.min(chartWidth - TOOLTIP_WIDTH, (chartWidth / (weather.length - 1)) * sliderIndex)

  return (
    <Fragment>
      {weather.map((dataPoint, index) => {
        const x = getXForTimestamp(new Date(dataPoint.time).valueOf(), weather, isDesktop)
        const previousX =
          index > 0 ? getXForTimestamp(new Date(weather[index - 1].time).valueOf(), weather, isDesktop) : x
        const nextX =
          index < weather.length - 1
            ? getXForTimestamp(new Date(weather[index + 1].time).valueOf(), weather, isDesktop)
            : x
        const slotStart = index === 0 ? 0 : (previousX + x) / 2
        const slotEnd = index === weather.length - 1 ? chartWidth : (x + nextX) / 2
        const width = (slotEnd - slotStart) / (dataPoint.rain > 0 && dataPoint.snowfall > 0 ? 2 : 1)
        const rainX = slotStart
        const snowfallX = slotStart + (dataPoint.rain > 0 ? width : 0)
        const height = getChartHeight(isDesktop)

        return (
          <Fragment key={`precipitation-per-hour-${dataPoint.time}`}>
            {dataPoint.rain > 0 ? (
              <rect
                id={`rain-per-hour-${dataPoint.time}`}
                x={rainX}
                y={height - height * scalePrecipitation(dataPoint.rain)}
                width={width}
                height={height * scalePrecipitation(dataPoint.rain)}
                fill={index === sliderIndex ? '#287fad' : '#4f9fc7'}
              />
            ) : null}
            {dataPoint.snowfall > 0 ? (
              <rect
                id={`snowfall-per-hour-${dataPoint.time}`}
                x={snowfallX}
                y={height - height * scalePrecipitation(dataPoint.snowfall)}
                width={width}
                height={height * scalePrecipitation(dataPoint.snowfall)}
                fill={index === sliderIndex ? '#a9ddf2' : '#c8efff'}
              />
            ) : null}
          </Fragment>
        )
      })}

      <rect
        x={tooltipX}
        y={getChartHeight(isDesktop) - 61}
        width={TOOLTIP_WIDTH}
        height={55}
        fill={'white'}
        filter={`url(#${FROSTED_GLASS_FILTER_ID})`}
      />
      <text fontSize={'small'} x={tooltipX + 5} y={getChartHeight(isDesktop) - 45}>
        {new Date(weather[sliderIndex].time).toLocaleTimeString()}
      </text>
      <text fontSize={'small'} x={tooltipX + 5} y={getChartHeight(isDesktop) - 30}>
        {t(['svg.rain'], { amount: weather[sliderIndex].rain.toFixed(2) })}
      </text>
      <text fontSize={'small'} x={tooltipX + 5} y={getChartHeight(isDesktop) - 15}>
        {t(['svg.snowfall'], { amount: weather[sliderIndex].snowfall.toFixed(2) })}
      </text>
    </Fragment>
  )
}
