import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { useDeviceSetPowerState, useValidatedDeviceDetails } from '@elgato/api-client'

import { PowerControl } from '../components/power-control'

type DevicePowerStateProps = {
  macAddress: string
}

export function DevicePowerStateControl({ macAddress }: DevicePowerStateProps) {
  const queryClient = useQueryClient()
  const [isUpdating, setIsUpdating] = useState(false)
  const [hasPowerStateError, setHasPowerStateError] = useState(false)
  const { data, isLoading, queryKey, error } = useValidatedDeviceDetails(macAddress, {
    query: { refetchInterval: isUpdating ? false : 10_000 },
  })
  const mutation = {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey })
    },
  }
  const { mutateAsync: setDevicePowerState } = useDeviceSetPowerState({ mutation })

  const updatePowerState = async (on: boolean) => {
    const previousData = data
    setIsUpdating(true)
    setHasPowerStateError(false)

    try {
      await queryClient.cancelQueries({ queryKey })

      if (previousData) {
        queryClient.setQueryData(queryKey, {
          ...previousData,
          state: { ...previousData.state, on },
        })
      }

      await setDevicePowerState({ macAddress, data: { on } })
    } catch {
      if (previousData) {
        queryClient.setQueryData(queryKey, previousData)
      }

      setHasPowerStateError(true)
    } finally {
      setIsUpdating(false)
    }
  }

  const toggle = () => {
    if (data) {
      void updatePowerState(!data.state.on)
    }
  }
  const turnOff = () => void updatePowerState(false)

  if (isLoading) {
    return null
  }

  if (error) {
    return (
      <div className={'power-control-group'}>
        <span className={'power-state is-unavailable'}>Unavailable</span>
        <button className={'text-action'} type={'button'} onClick={turnOff} disabled={isUpdating}>
          Turn off
        </button>
        {hasPowerStateError && <span role={'alert'}>Unable to update power state. Try again.</span>}
      </div>
    )
  }

  const state = data?.state.on ? 'on' : 'off'

  return (
    <div className={'power-control-group'}>
      <span className={`power-state is-${state}`}>{state === 'on' ? 'On' : 'Off'}</span>
      <PowerControl state={state} onClick={toggle} disabled={isUpdating} />
      {hasPowerStateError && <span role={'alert'}>Unable to update power state. Try again.</span>}
    </div>
  )
}
