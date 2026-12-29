import { useForm } from 'react-hook-form'

import { useAddManualDevice } from '@elgato/api-client'

type Fields = {
  address: string
}

export function ManualDevice() {
  const { mutate } = useAddManualDevice()

  const { register, handleSubmit } = useForm<Fields>()

  const onSubmit = (data: Fields) => {
    mutate({ address: data.address })
  }

  return (
    <form className={'manual-device-form'} onSubmit={handleSubmit(onSubmit)}>
      <label htmlFor={'manual-device-address'}>Device address</label>
      <div className={'form-action-row'}>
        <input
          id={'manual-device-address'}
          className={'text-input'}
          type={'text'}
          placeholder={'192.168.1.42'}
          {...register('address')}
        />
        <button className={'primary-action'} type={'submit'}>
          Add light
        </button>
      </div>
    </form>
  )
}
