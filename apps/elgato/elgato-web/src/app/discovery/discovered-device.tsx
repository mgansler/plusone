import { useQueryClient } from '@tanstack/react-query'
import type { Attributes } from 'react'

import type { DiscoveredDevicesResponseDto } from '@elgato/api-client'
import { getDiscoveredDevicesQueryKey, useAddDiscoveredDevice } from '@elgato/api-client'

type DiscoveredDeviceProps = Attributes & {
  device: DiscoveredDevicesResponseDto['devices'][0]
}

export function DiscoveredDevice({ device }: DiscoveredDeviceProps) {
  const queryClient = useQueryClient()
  const { mutate } = useAddDiscoveredDevice({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: getDiscoveredDevicesQueryKey() })
      },
    },
  })

  const handleAddDevice = () => {
    mutate({ deviceId: device.id })
  }

  return (
    <article className={'discovered-device-card'}>
      <div className={'discovered-device-copy'}>
        <h3>{device.displayName}</h3>
        <p>{device.productName}</p>
      </div>
      {device.isControlled ? (
        <span className={'added-label'}>Added</span>
      ) : (
        <button className={'secondary-action'} type={'button'} onClick={handleAddDevice}>
          Add light
        </button>
      )}
    </article>
  )
}
