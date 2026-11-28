import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

import { useIsDesktop } from '../use-is-desktop'

import { FROSTED_GLASS_FILTER_ID } from './frosted-glass-filter'
import { CHART_COLORS, getChartHeight, getChartWidth, getXForTimestamp } from './shared'

function scalePrecipitation(amount: number): number {
  return Math.min(1, Math.log10(amount + 1) * 1.1)
}

const TOOLTIP_WIDTH = 140

type PrecipitationBarProps = {
  id: string
  x: number
  y: number
  width: number
  height: number
  fill: string
  roundLeft: boolean
  roundRight: boolean
}

function PrecipitationBar({ id, x, y, width, height, fill, roundLeft, roundRight }: Readonly<PrecipitationBarProps>) {
  if (!roundLeft && !roundRight) {
    return <rect id={id} x={x} y={y} width={width} height={height} fill={fill} />
  }

  const radius = Math.min(8, width / 2, height)
  const bottom = y + height
  const rightSide = roundRight
    ? `V ${bottom - radius} Q ${x + width} ${bottom} ${x + width - radius} ${bottom}`
    : `V ${bottom}`
  const path = [
    `M ${x} ${y}`,
    `H ${x + width}`,
    rightSide,
    `H ${x + (roundLeft ? radius : 0)}`,
    roundLeft ? `Q ${x} ${bottom} ${x} ${bottom - radius}` : '',
    'Z',
  ]
    .filter(Boolean)
    .join(' ')

  const clipPathId = `precipitation-clip-${id}`

  return (
    <Fragment>
      <defs>
        <clipPath id={clipPathId} clipPathUnits="userSpaceOnUse">
          <path d={path} />
        </clipPath>
      </defs>
      <rect id={id} x={x} y={y} width={width} height={height} fill={fill} clipPath={`url(#${clipPathId})`} />
    </Fragment>
  )
}

type RainPerHourProps = {
  weather: Array<WeatherDataResponseDto>
  sliderIndex: number
}
export function RainPerHour({ weather, sliderIndex }: Readonly<RainPerHourProps>) {
  const { t } = useTranslation()
  const isDesktop = useIsDesktop()
  const chartWidth = getChartWidth(isDesktop)
  const chartHeight = getChartHeight(isDesktop)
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
        const isFirst = index === 0
        const isLast = index === weather.length - 1
        const rainHeight = chartHeight * scalePrecipitation(dataPoint.rain)
        const snowfallHeight = chartHeight * scalePrecipitation(dataPoint.snowfall)

        return (
          <Fragment key={`precipitation-per-hour-${dataPoint.time}`}>
            {dataPoint.rain > 0 ? (
              <PrecipitationBar
                id={`rain-per-hour-${dataPoint.time}`}
                x={rainX}
                y={chartHeight - rainHeight}
                width={width}
                height={rainHeight}
                fill={index === sliderIndex ? CHART_COLORS.selectedRain : CHART_COLORS.rain}
                roundLeft={isFirst}
                roundRight={isLast && dataPoint.snowfall === 0}
              />
            ) : null}
            {dataPoint.snowfall > 0 ? (
              <PrecipitationBar
                id={`snowfall-per-hour-${dataPoint.time}`}
                x={snowfallX}
                y={chartHeight - snowfallHeight}
                width={width}
                height={snowfallHeight}
                fill={index === sliderIndex ? CHART_COLORS.selectedSnowfall : CHART_COLORS.snowfall}
                roundLeft={isFirst && dataPoint.rain === 0}
                roundRight={isLast}
              />
            ) : null}
          </Fragment>
        )
      })}

      <rect
        x={tooltipX}
        y={getChartHeight(isDesktop) - 39}
        width={TOOLTIP_WIDTH}
        height={34}
        rx={6}
        fill={'#ffffff'}
        fillOpacity={0.9}
        stroke={'#e5ebe7'}
        strokeWidth={1}
        filter={`url(#${FROSTED_GLASS_FILTER_ID})`}
      />
      <text fontSize={12} fontWeight={550} fill={'#52645b'} x={tooltipX + 8} y={getChartHeight(isDesktop) - 24}>
        {t(['svg.rain'], { amount: weather[sliderIndex].rain.toFixed(2) })}
      </text>
      <text fontSize={12} fontWeight={550} fill={'#52645b'} x={tooltipX + 8} y={getChartHeight(isDesktop) - 9}>
        {t(['svg.snowfall'], { amount: weather[sliderIndex].snowfall.toFixed(2) })}
      </text>
    </Fragment>
  )
}
