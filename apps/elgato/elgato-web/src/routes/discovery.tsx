import { createFileRoute } from '@tanstack/react-router'

import { useValidatedDiscoveredDevicesList } from '@elgato/api-client'

import { DiscoveredDevice } from '../app/discovery/discovered-device'
import { ManualDevice } from '../app/discovery/manual-device'

export const Route = createFileRoute('/discovery')({
  component: RouteComponent,
})

function RouteComponent() {
  const { data: discoveredDevices } = useValidatedDiscoveredDevicesList()

  return (
    <div className={'page-stack secondary-page'}>
      <section className={'page-intro'}>
        <h1>Add device</h1>
        <p className={'page-description'}>Search the local network or add a device by address.</p>
      </section>

      <section className={'page-section discovery-list'} aria-label={'Discovered lights'}>
        {discoveredDevices?.devices.map((device) => (
          <DiscoveredDevice key={device.id} device={device} />
        ))}
        {discoveredDevices?.devices.length === 0 && (
          <div className={'empty-state empty-state-card'}>
            <h2>No devices found</h2>
            <p>Check that the light is powered on and connected to this network.</p>
          </div>
        )}
      </section>

      <section className={'form-card'}>
        <div className={'section-heading compact-heading'}>
          <h2>Add by address</h2>
        </div>
        <ManualDevice />
      </section>
    </div>
  )
}
