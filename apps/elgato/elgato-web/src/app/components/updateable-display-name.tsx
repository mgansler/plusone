import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { useSetDisplayName, useValidatedDeviceDetails } from '@elgato/api-client'

type DisplayNameFormFields = {
  displayName: string
}

type UpdatableDisplayNameProps = {
  deviceId: string
}

export function UpdatableDisplayName({ deviceId }: Readonly<UpdatableDisplayNameProps>) {
  const [isEditing, setIsEditing] = useState<boolean>(false)

  const queryClient = useQueryClient()
  const { data: deviceDetails, queryKey, isLoading } = useValidatedDeviceDetails(deviceId)

  const { mutate } = useSetDisplayName({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey })
      },
    },
  })

  const { handleSubmit, register } = useForm<DisplayNameFormFields>({ values: deviceDetails })

  const onSubmit = (data: DisplayNameFormFields) => {
    const displayName = data.displayName.trim()
    mutate({ macAddress: deviceId, data: { displayName } })
    setIsEditing(false)
  }

  const enableEditMode = isEditing || (!isLoading && (deviceDetails?.displayName?.length ?? 0) < 1)

  if (isLoading || typeof deviceDetails === 'undefined') {
    return null
  }

  if (!enableEditMode) {
    return (
      <div className={'display-name-row'}>
        <h1>{deviceDetails.details.displayName}</h1>
        <button className={'text-action'} type={'button'} onClick={() => setIsEditing(true)}>
          Edit name
        </button>
      </div>
    )
  }

  return (
    <form className={'display-name-form'} onSubmit={handleSubmit(onSubmit)}>
      <input
        className={'text-input'}
        type={'text'}
        aria-label={'Device name'}
        {...register('displayName', { minLength: 5 })}
      />
      <button className={'primary-action'} type={'submit'} hidden={!enableEditMode}>
        Save
      </button>
    </form>
  )
}
