import type { Attributes } from 'react'
import { useForm } from 'react-hook-form'

import type { DeviceResponseDto } from '@elgato/api-client'
import { useUpdateDeviceSettings, useValidatedDeviceList, useValidatedDeviceSettings } from '@elgato/api-client'

type Fields = {
  sunrise: boolean
  sunset: boolean
}

type DeviceSettingsProps = Attributes & {
  device: DeviceResponseDto
}

export function DeviceSettings({ device }: DeviceSettingsProps) {
  const { data: currentDeviceSettings } = useValidatedDeviceSettings(device.macAddress)
  const { mutate } = useUpdateDeviceSettings()

  const { handleSubmit, register } = useForm<Fields>({ values: currentDeviceSettings })

  const onSubmit = (data: Fields) => {
    mutate({ macAddress: device.macAddress, data })
  }

  return (
    <form className={'device-settings-form'} onSubmit={handleSubmit(onSubmit)}>
      <fieldset>
        <legend>{device.displayName}</legend>

        <label>
          <input type={'checkbox'} {...register('sunrise')} />
          <span>Enable at sunrise</span>
        </label>

        <label>
          <input type={'checkbox'} {...register('sunset')} />
          <span>Enable at sunset</span>
        </label>

        <button className={'secondary-action'} type={'submit'}>
          Save routine
        </button>
      </fieldset>
    </form>
  )
}

export function DevicesSettings() {
  const { data: { devices } = {} } = useValidatedDeviceList()

  return (
    <div className={'device-settings-list'}>
      {devices?.map((device) => (
        <DeviceSettings key={device.macAddress} device={device} />
      ))}
    </div>
  )
}
