import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

import { useIsDesktop } from '../use-is-desktop'

import { FROSTED_GLASS_FILTER_ID } from './frosted-glass-filter'
import {
  CHART_COLORS,
  getChartHeight,
  getChartWidth,
  getXForTimestamp,
  isReferenceMarkerTime,
  mightBeFreezing,
} from './shared'

function getYForTemperature(temperature: number, isDesktop: boolean): number {
  return getChartHeight(isDesktop) / 3 - temperature * 3
}

type SoilTemperatureProps = {
  weather: Array<WeatherDataResponseDto>
  sliderIndex: number
}

export function SoilTemperature({ weather, sliderIndex }: Readonly<SoilTemperatureProps>) {
  const { t } = useTranslation()
  const isDesktop = useIsDesktop()

  if (!mightBeFreezing(weather)) {
    return null
  }

  return (
    <Fragment>
      <line
        id={'temperature-threshold'}
        stroke={CHART_COLORS.temperatureThreshold}
        strokeWidth={1}
        strokeDasharray={'5 7'}
        strokeLinecap={'round'}
        opacity={0.85}
        x1={0}
        x2={getChartWidth(isDesktop)}
        y1={getChartHeight(isDesktop) / 3}
        y2={getChartHeight(isDesktop) / 3}
      />

      <polyline
        id={'temperature'}
        stroke={CHART_COLORS.soilTemperature}
        strokeWidth={2}
        strokeLinecap={'round'}
        strokeLinejoin={'round'}
        fill={'none'}
        points={weather
          .map(
            (dataPoint, index) =>
              `${getXForTimestamp(new Date(weather[index].time).valueOf(), weather, isDesktop)} ${getYForTemperature(dataPoint.soilTemperature0cm, isDesktop)}`,
          )
          .join(' ')}
      />

      {weather.map((dataPoint, index) => {
        if (index !== sliderIndex && !isReferenceMarkerTime(dataPoint.time)) return null

        const isSelected = index === sliderIndex
        return (
          <circle
            key={`soil-temperature-${dataPoint.time}`}
            data-marker-type={isSelected ? 'selected' : 'reference'}
            data-marker-time={dataPoint.time}
            cx={getXForTimestamp(new Date(dataPoint.time).valueOf(), weather, isDesktop)}
            cy={getYForTemperature(dataPoint.soilTemperature0cm, isDesktop)}
            r={isSelected ? 4.5 : 3}
            fill={isSelected ? CHART_COLORS.soilTemperature : 'white'}
            stroke={CHART_COLORS.soilTemperature}
            strokeWidth={isSelected ? 2 : 1.5}
          />
        )
      })}

      <rect
        x={Math.min(getChartWidth(isDesktop) - 135, (getChartWidth(isDesktop) / (weather.length - 1)) * sliderIndex)}
        y={getYForTemperature(weather[sliderIndex].soilTemperature0cm, isDesktop) - 22}
        width={135}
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
          getChartWidth(isDesktop) - 135,
          (getChartWidth(isDesktop) / (weather.length - 1)) * sliderIndex + 5,
        )}
        y={getYForTemperature(weather[sliderIndex].soilTemperature0cm, isDesktop) - 5}
      >
        {t(['svg.soilTemperature'], { amount: weather[sliderIndex].soilTemperature0cm.toFixed(1) })}
      </text>
    </Fragment>
  )
}
