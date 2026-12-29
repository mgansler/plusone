import { useQueryClient } from '@tanstack/react-query'
import { useFieldArray, useForm } from 'react-hook-form'

import {
  getGetCommandsQueryKey,
  useCreateCommand,
  useUpdateCommand,
  useValidatedDeviceList,
  useValidatedGetCommand,
} from '@elgato/api-client'

type UpdatableCommandFields = {
  name: string
  actions: Array<{
    macAddress: string
    on: boolean
    powerOnly: boolean
    hue?: string
    saturation?: string
    brightness?: string
  }>
}

export const COMMAND_ID_DOES_NOT_EXIST = -1

const actionDefaults = {
  macAddress: '',
  on: true,
  powerOnly: true,
}

type UpdatableCommandProps = {
  commandId: number
}

export function UpdatableCommand({ commandId }: Readonly<UpdatableCommandProps>) {
  const queryClient = useQueryClient()
  const onMutationSuccess = async () => {
    await queryClient.invalidateQueries({ queryKey: getGetCommandsQueryKey() })
  }

  const { data: currentCommand } = useValidatedGetCommand(commandId, {
    query: { enabled: commandId !== COMMAND_ID_DOES_NOT_EXIST },
  })
  const { data: deviceList } = useValidatedDeviceList()
  const { mutate: createCommand } = useCreateCommand({ mutation: { onSuccess: onMutationSuccess } })
  const { mutate: updateCommand } = useUpdateCommand({ mutation: { onSuccess: onMutationSuccess } })

  const { control, handleSubmit, register, getValues } = useForm<UpdatableCommandFields>({
    values: currentCommand as UpdatableCommandFields,
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'actions' })

  const onSubmit = (formContent: UpdatableCommandFields) => {
    const data = {
      ...formContent,
      actions: formContent.actions.map((action) => ({
        ...action,
        hue: action.hue === '' ? undefined : Number(action.hue),
        brightness: action.brightness === '' ? undefined : Number(action.brightness),
        saturation: action.saturation === '' ? undefined : Number(action.saturation),
      })),
    }

    if (commandId === COMMAND_ID_DOES_NOT_EXIST) {
      createCommand({ data })
    } else {
      updateCommand({ commandId, data })
    }
  }

  const availableDevices = deviceList?.devices.filter(
    ({ macAddress }) => !(getValues('actions') ?? []).map((action) => action.macAddress).includes(macAddress),
  )

  return (
    <form className={'command-form'} onSubmit={handleSubmit(onSubmit)}>
      <label>
        Scene name
        <input className={'text-input'} type={'text'} {...register('name')} />
      </label>

      {fields.map((field, index) => {
        const selectedDevice = deviceList?.devices.find(
          (device) => device.macAddress === getValues('actions')[index].macAddress,
        )

        return (
          <fieldset className={'command-action-form'} key={field.id}>
            <label className={'grid grid-cols-[2fr_3fr_2fr]'}>
              Device
              <select className={'text-input'} {...register(`actions.${index}.macAddress` as const)}>
                {selectedDevice && <option value={selectedDevice.macAddress}>{selectedDevice.displayName}</option>}
                {availableDevices?.map((device) => (
                  <option key={device.macAddress} value={device.macAddress}>
                    {device.displayName}
                  </option>
                ))}
              </select>
            </label>

            <label className={'grid grid-cols-[2fr_3fr_2fr]'}>
              Power State
              <input type={'checkbox'} {...register(`actions.${index}.on` as const)} />
            </label>

            <label className={'grid grid-cols-[2fr_3fr_2fr]'}>
              Power Only
              <input type={'checkbox'} {...register(`actions.${index}.powerOnly` as const)} />
            </label>

            <label className={'grid grid-cols-[2fr_3fr_2fr]'}>
              Hue
              <input className={'text-input'} type={'number'} {...register(`actions.${index}.hue` as const)} />
            </label>

            <label className={'grid grid-cols-[2fr_3fr_2fr]'}>
              Saturation
              <input className={'text-input'} type={'number'} {...register(`actions.${index}.saturation` as const)} />
            </label>

            <label className={'grid grid-cols-[2fr_3fr_2fr]'}>
              Brightness
              <input className={'text-input'} type={'number'} {...register(`actions.${index}.brightness` as const)} />
            </label>

            <button className={'text-action danger-action'} type={'button'} onClick={() => remove(index)}>
              Remove Action
            </button>
          </fieldset>
        )
      })}

      <button className={'secondary-action'} type={'button'} onClick={() => append(actionDefaults)}>
        Add Action
      </button>

      <button className={'primary-action'} type={'submit'}>
        Save scene
      </button>
    </form>
  )
}
