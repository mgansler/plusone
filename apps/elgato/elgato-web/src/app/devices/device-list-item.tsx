import { Link } from '@tanstack/react-router'
import type { Attributes } from 'react'

import type { DeviceListResponseDto } from '@elgato/api-client'

import { Route as DeviceDetailsRoute } from '../../routes/devices/$macAddress'

import { DevicePowerStateControl } from './device-power-state-control'

type DeviceListItemProps = Attributes & {
  device: DeviceListResponseDto['devices'][0]
}

export function DeviceListItem({ device }: DeviceListItemProps) {
  return (
    <article className={'device-card'}>
      <div className={'device-card-footer'}>
        <div className={'device-copy'}>
          <h3>{device.displayName}</h3>
        </div>
        <DevicePowerStateControl macAddress={device.macAddress} />
      </div>
      <Link
        className={'device-details-link'}
        to={DeviceDetailsRoute.to}
        params={{ macAddress: device.macAddress }}
        aria-label={`View ${device.displayName} details`}
      >
        Device settings
      </Link>
    </article>
  )
}
