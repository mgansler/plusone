import { useEffect, useMemo, useState } from 'react'

import { useValidatedDeviceList } from '@elgato/api-client'

import { loadDeviceOrder, moveDeviceOrder, reconcileDeviceOrder, saveDeviceOrder } from '../devices/device-order'

export function DeviceOrderSettings() {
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

  const moveDevice = (macAddress: string, direction: -1 | 1) => {
    const nextOrder = moveDeviceOrder(reconciledOrder.macAddresses, macAddress, direction)
    setPreferredOrder(nextOrder)
    saveDeviceOrder(nextOrder)
  }

  if (isLoading) {
    return <div className={'empty-state'}>Loading devices…</div>
  }

  if (isError) {
    return <div className={'empty-state'}>Couldn’t load devices. Try again later.</div>
  }

  if (devices.length === 0) {
    return <div className={'empty-state'}>No devices available to reorder.</div>
  }

  return (
    <ol className={'device-order-list'}>
      {reconciledOrder.devices.map((device, index) => (
        <li key={device.macAddress} className={'device-order-item'}>
          <span className={'device-order-name'}>{device.displayName}</span>
          <div className={'device-order-actions'}>
            <button
              type={'button'}
              aria-label={`Move ${device.displayName} up`}
              disabled={index === 0}
              onClick={() => moveDevice(device.macAddress, -1)}
            >
              ↑
            </button>
            <button
              type={'button'}
              aria-label={`Move ${device.displayName} down`}
              disabled={index === reconciledOrder.devices.length - 1}
              onClick={() => moveDevice(device.macAddress, 1)}
            >
              ↓
            </button>
          </div>
        </li>
      ))}
    </ol>
  )
}
