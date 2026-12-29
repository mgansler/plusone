import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link, Outlet } from '@tanstack/react-router'

import { useValidatedDeviceList } from '@elgato/api-client'

import { DeviceListItem } from '../app/devices/device-list-item'
import { loadDeviceOrder, reconcileDeviceOrder, saveDeviceOrder } from '../app/devices/device-order'

export const Route = createFileRoute('/')({
  component: DeviceListComponent,
})

function DeviceListComponent() {
  const { data, isLoading, isError } = useValidatedDeviceList({ query: { refetchInterval: 10_000 } })
  const devices = useMemo(() => data?.devices ?? [], [data?.devices])
  const [preferredOrder, setPreferredOrder] = useState(loadDeviceOrder)
  const reconciledOrder = useMemo(() => reconcileDeviceOrder(devices, preferredOrder), [devices, preferredOrder])

  useEffect(() => {
    if (!data || preferredOrder.length === 0) {
      return
    }

    const hasSameOrder =
      reconciledOrder.macAddresses.every((macAddress, index) => macAddress === preferredOrder[index]) &&
      reconciledOrder.macAddresses.length === preferredOrder.length
    if (!hasSameOrder) {
      setPreferredOrder(reconciledOrder.macAddresses)
      saveDeviceOrder(reconciledOrder.macAddresses)
    }
  }, [data, preferredOrder, reconciledOrder.macAddresses])

  return (
    <div className={'page-stack dashboard-page'}>
      <section className={'lights-section'} aria-labelledby={'lights-heading'}>
        <div className={'section-heading'}>
          <h1 id={'lights-heading'}>Lights</h1>
          <span className={'device-count'}>
            {isLoading ? 'Loading…' : `${devices.length} ${devices.length === 1 ? 'device' : 'devices'}`}
          </span>
        </div>

        {isLoading && <div className={'empty-state'}>Finding your lights…</div>}
        {isError && (
          <div className={'empty-state'}>Couldn’t reach your lights. Check your local connection and try again.</div>
        )}
        {!isLoading && !isError && devices.length === 0 && (
          <div className={'empty-state empty-state-card'}>
            <h2>No lights added</h2>
            <p>Add a light from your network to control it here.</p>
            <Link className={'primary-action'} to={'/discovery'}>
              Add device
            </Link>
          </div>
        )}
        {devices.length > 0 && (
          <div className={'device-grid'}>
            {reconciledOrder.devices.map((device) => (
              <DeviceListItem key={device.macAddress} device={device} />
            ))}
          </div>
        )}
      </section>

      <Outlet />
    </div>
  )
}
