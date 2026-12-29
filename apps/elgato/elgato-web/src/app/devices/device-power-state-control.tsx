import { useQueryClient } from '@tanstack/react-query'

import { useDeviceSetPowerState, useToggleDevice, useValidatedDeviceDetails } from '@elgato/api-client'

import { PowerControl } from '../components/power-control'

type DevicePowerStateProps = {
  macAddress: string
}

export function DevicePowerStateControl({ macAddress }: DevicePowerStateProps) {
  const queryClient = useQueryClient()
  const { data, isLoading, queryKey, error } = useValidatedDeviceDetails(macAddress, {
    query: { refetchInterval: 10_000 },
  })
  const mutation = {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
    },
  }
  const { mutate: toggleDevice } = useToggleDevice({ mutation })
  const { mutate: setDevicePowerState } = useDeviceSetPowerState({ mutation })

  const toggle = () => toggleDevice({ macAddress })
  const turnOff = () => setDevicePowerState({ macAddress, data: { on: false } })

  if (isLoading) {
    return null
  }

  if (error) {
    return (
      <div className={'power-control-group'}>
        <span className={'power-state is-unavailable'}>Unavailable</span>
        <button className={'text-action'} type={'button'} onClick={turnOff}>
          Turn off
        </button>
      </div>
    )
  }

  const state = data?.state.on ? 'on' : 'off'

  return (
    <div className={'power-control-group'}>
      <span className={`power-state is-${state}`}>{state === 'on' ? 'On' : 'Off'}</span>
      <PowerControl state={state} onClick={toggle} />
    </div>
  )
}
