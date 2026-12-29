import { createFileRoute, Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { throttle } from 'lodash'
import { convert } from 'colvertize'

import { DeviceType, useTransitionToColor, useValidatedDeviceDetails } from '@elgato/api-client'

import { UpdatableDisplayName } from '../../app/components/updateable-display-name'
import { LightColorPicker } from '../../app/components/color-picker'
import { DevicePowerStateControl } from '../../app/devices/device-power-state-control'
import { GetStreamDeckUrl } from '../../app/devices/get-stream-deck-url'
import { Route as DashboardRoute } from '../index'

export const Route = createFileRoute('/devices/$macAddress')({
  component: DeviceDetailsComponent,
})

function DeviceDetailsComponent() {
  const { macAddress } = Route.useParams()

  const queryClient = useQueryClient()
  const { data: deviceDetails, queryKey } = useValidatedDeviceDetails(macAddress)
  const { mutate } = useTransitionToColor({
    mutation: { onSuccess: () => queryClient.invalidateQueries({ queryKey }) },
  })
  const transitionToColor = throttle(mutate, 1200)

  const setStripColor = (color: string) => {
    const { h, s, l } = convert(color, 'hsl')
    const hue = Math.round(h)
    const saturation = Math.round(s * 100)
    const brightness = Math.round(l * 100)
    transitionToColor({ macAddress, data: { hue, saturation, brightness } })
  }

  return (
    <div className={'page-stack detail-page'}>
      <Link className={'back-link'} to={DashboardRoute.to}>
        <span aria-hidden={'true'}>←</span> All lights
      </Link>

      <section className={'detail-card'}>
        <div className={'detail-heading'}>
          <UpdatableDisplayName deviceId={macAddress} />
        </div>

        <div className={'detail-control-row'}>
          <div>
            <h3>Power</h3>
          </div>
          <DevicePowerStateControl macAddress={macAddress} />
        </div>

        {deviceDetails?.details.deviceType === DeviceType.LightStrip && (
          <div className={'detail-control-row color-control-row'}>
            <div>
              <h3>Light color</h3>
            </div>
            <LightColorPicker
              hue={deviceDetails.state.hue ?? 0}
              saturation={deviceDetails.state.saturation ?? 0}
              brightness={deviceDetails.state.brightness ?? 0}
              setColor={setStripColor}
            />
          </div>
        )}

        <div className={'stream-deck-control'}>
          <div>
            <h3>Stream Deck</h3>
            <p>Copy a direct toggle URL for a key.</p>
          </div>
          <GetStreamDeckUrl macAddress={macAddress} />
        </div>
      </section>
    </div>
  )
}
