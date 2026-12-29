import { createFileRoute } from '@tanstack/react-router'

import { DeviceOrderSettings } from '../app/settings/device-order-settings'
import { LocationSettings } from '../app/settings/location-settings'
import { DevicesSettings } from '../app/settings/device-settings'

export const Route = createFileRoute('/settings')({
  component: RouteComponent,
})

function RouteComponent() {
  return (
    <div className={'page-stack secondary-page'}>
      <section className={'page-intro'}>
        <h1>Settings</h1>
      </section>
      <section className={'form-card settings-card'}>
        <div className={'section-heading compact-heading'}>
          <h2>Home device order</h2>
        </div>
        <p className={'page-description'}>Choose the order lights appear on Home.</p>
        <DeviceOrderSettings />
      </section>
      <section className={'form-card settings-card'}>
        <div className={'section-heading compact-heading'}>
          <h2>Location</h2>
        </div>
        <LocationSettings />
      </section>
      <section className={'form-card settings-card'}>
        <div className={'section-heading compact-heading'}>
          <h2>Device routines</h2>
        </div>
        <DevicesSettings />
      </section>
    </div>
  )
}
