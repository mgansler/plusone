import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { useUpdateLocation, useValidatedCurrentLocation } from '@elgato/api-client'

type LocationFormFields = {
  name: string
  longitude: number
  latitude: number
}

export function LocationSettings() {
  const [lookupFailed, setLookupFailed] = useState<boolean>(false)
  const [lookupInProgress, setLookupInProgress] = useState<boolean>(false)

  const { data: currentLocationSettings } = useValidatedCurrentLocation()
  const { mutate } = useUpdateLocation()

  const { handleSubmit, register, reset } = useForm<LocationFormFields>({ values: currentLocationSettings })

  const getGeoCoordinates = () => {
    setLookupInProgress(true)
    navigator.geolocation.getCurrentPosition(
      (currentPosition) => {
        reset((formValues) => {
          return {
            ...formValues,
            longitude: currentPosition.coords.longitude,
            latitude: currentPosition.coords.latitude,
          }
        })
        setLookupInProgress(false)
      },
      (postionError) => {
        if (postionError.PERMISSION_DENIED) {
          alert('Permission denied, check your settings.')
        }
        setLookupFailed(true)
        setLookupInProgress(false)
      },
    )
  }

  const onSubmit = (data: LocationFormFields) => {
    mutate({ data })
  }

  return (
    <form className={'settings-form'} onSubmit={handleSubmit(onSubmit)}>
      <fieldset>
        <label>
          <span>Name</span>
          <input className={'text-input'} type={'text'} {...register('name')} />
        </label>
        <button
          className={'secondary-action location-action'}
          type={'button'}
          onClick={getGeoCoordinates}
          disabled={lookupInProgress}
        >
          {lookupInProgress ? 'Finding your location…' : 'Use current location'}
        </button>

        <label>
          <span>Longitude</span>
          <input
            className={'text-input'}
            type={'number'}
            step={'any'}
            {...register('longitude')}
            disabled={!lookupFailed}
          />
        </label>

        <label>
          <span>Latitude</span>
          <input
            className={'text-input'}
            type={'number'}
            step={'any'}
            {...register('latitude')}
            disabled={!lookupFailed}
          />
        </label>

        <button className={'primary-action'} type={'submit'}>
          Save location
        </button>
      </fieldset>
    </form>
  )
}
