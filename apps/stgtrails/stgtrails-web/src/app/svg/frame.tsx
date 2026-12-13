import type { ReactNode } from 'react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { SunriseSunsetResponseDto } from '@plusone/stgtrails-api-client'

import { useIsDesktop } from '../use-is-desktop'

import { getChartHeight, getChartWidth, getSunsetString, WEEKDAYS } from './shared'

function getXForTimestamp(timestamp: Date, first: Date, last: Date, isDesktop: boolean): number {
  const end = last.valueOf() - first.valueOf()
  const now = timestamp.valueOf() - first.valueOf()

  return (getChartWidth(isDesktop) / end) * now
}

type FrameProps = {
  timestamps: Array<Date>
  sunriseSunset: Array<SunriseSunsetResponseDto>
}

export function Frame({ timestamps, sunriseSunset }: Readonly<FrameProps>) {
  const { t, i18n } = useTranslation()
  const isDesktop = useIsDesktop()

  return (
    <Fragment>
      <rect
        id={'outer-frame'}
        x={0}
        y={0}
        width={getChartWidth(isDesktop)}
        height={getChartHeight(isDesktop)}
        stroke={'#dce5e0'}
        strokeWidth={1}
        rx={8}
        fill={'none'}
      />

      {
        timestamps
          .filter((datetime) => datetime.getHours() === 0)
          .map((datetime) => {
            const x = getXForTimestamp(datetime, timestamps[0], timestamps[timestamps.length - 1], isDesktop)
            const formattedDate = datetime.toLocaleDateString(i18n.language)

            return (
              <Fragment key={formattedDate}>
                <text x={x + 8} y={20} fill={'#52645b'} fontSize={13} fontWeight={600}>
                  {t([WEEKDAYS[datetime.getDay()]])}, {formattedDate}
                </text>
                <text x={x + 8} y={37} fill={'#829087'} fontSize={11}>
                  {getSunsetString(t, datetime, sunriseSunset, i18n.language)}
                </text>
                {x > 0 && x < getChartWidth(isDesktop) ? (
                  <line stroke={'#e4ebe7'} strokeWidth={1} x1={x} x2={x} y1={0} y2={getChartHeight(isDesktop)} />
                ) : null}
              </Fragment>
            )
          }) as ReactNode
      }
    </Fragment>
  )
}
