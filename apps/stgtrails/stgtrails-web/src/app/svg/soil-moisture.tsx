import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

import { useIsDesktop } from '../use-is-desktop'

import { FROSTED_GLASS_FILTER_ID } from './frosted-glass-filter'
import { CHART_COLORS, getChartHeight, getChartWidth, getXForTimestamp, isReferenceMarkerTime } from './shared'

function getYForMoisture(moisture: number, isDesktop: boolean): number {
  return getChartHeight(isDesktop) - moisture * getChartHeight(isDesktop)
}

type SoilMoistureProps = {
  weather: Array<WeatherDataResponseDto>
  sliderIndex: number
  moistureThreshold: number
}

export function SoilMoisture({ weather, sliderIndex, moistureThreshold }: Readonly<SoilMoistureProps>) {
  const { t } = useTranslation()
  const isDesktop = useIsDesktop()

  return (
    <Fragment>
      <line
        id={'moisture-threshold'}
        stroke={CHART_COLORS.moistureThreshold}
        strokeWidth={1}
        strokeDasharray={'5 7'}
        strokeLinecap={'round'}
        opacity={0.85}
        x1={0}
        x2={getChartWidth(isDesktop)}
        y1={getChartHeight(isDesktop) * (1 - moistureThreshold)}
        y2={getChartHeight(isDesktop) * (1 - moistureThreshold)}
      />

      <polyline
        id={'moisture'}
        stroke={CHART_COLORS.moisture}
        strokeWidth={2}
        strokeLinecap={'round'}
        strokeLinejoin={'round'}
        fill={'none'}
        points={weather
          .map((dataPoint, index) => {
            return `${getXForTimestamp(new Date(weather[index].time).valueOf(), weather, isDesktop)} ${getYForMoisture(dataPoint.soilMoisture0To1cm, isDesktop)}`
          })
          .join(' ')}
      />

      {weather.map((dataPoint, index) => {
        if (index !== sliderIndex && !isReferenceMarkerTime(dataPoint.time)) return null

        const isSelected = index === sliderIndex
        return (
          <circle
            key={`soil-moisture-${dataPoint.time}`}
            data-marker-type={isSelected ? 'selected' : 'reference'}
            data-marker-time={dataPoint.time}
            cx={getXForTimestamp(new Date(dataPoint.time).valueOf(), weather, isDesktop)}
            cy={getYForMoisture(dataPoint.soilMoisture0To1cm, isDesktop)}
            r={isSelected ? 4.5 : 3}
            fill={isSelected ? CHART_COLORS.moisture : 'white'}
            stroke={CHART_COLORS.moisture}
            strokeWidth={isSelected ? 2 : 1.5}
          />
        )
      })}

      <rect
        x={Math.min(getChartWidth(isDesktop) - 120, (getChartWidth(isDesktop) / (weather.length - 1)) * sliderIndex)}
        y={getYForMoisture(weather[sliderIndex].soilMoisture0To1cm, isDesktop) - 22}
        width={120}
        height={26}
        rx={6}
        fill={'#ffffff'}
        fillOpacity={0.9}
        stroke={'#e5ebe7'}
        strokeWidth={1}
        filter={`url(#${FROSTED_GLASS_FILTER_ID})`}
      />
      <text
        fontSize={12}
        fontWeight={550}
        fill={'#52645b'}
        x={Math.min(
          getChartWidth(isDesktop) - 120,
          (getChartWidth(isDesktop) / (weather.length - 1)) * sliderIndex + 5,
        )}
        y={getYForMoisture(weather[sliderIndex].soilMoisture0To1cm, isDesktop) - 5}
      >
        {t(['svg.soilMoisture'], { amount: Math.round(weather[sliderIndex].soilMoisture0To1cm * 100) })}
      </text>
    </Fragment>
  )
}
