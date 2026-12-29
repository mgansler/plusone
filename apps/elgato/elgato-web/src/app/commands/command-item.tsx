import type { Attributes } from 'react'
import { useState } from 'react'

import type { CommandResponseDto } from '@elgato/api-client'
import { useDeleteCommand, useTriggerAppleShortcutsCommand } from '@elgato/api-client'

import { UpdatableCommand } from './updatable-command'

type CommandItemProps = Attributes & {
  command: CommandResponseDto
}

export function CommandItem({ command }: CommandItemProps) {
  const [isEditing, setIsEditing] = useState<boolean>(false)

  const { mutate: runCommand } = useTriggerAppleShortcutsCommand()
  const { mutate: deleteCommand } = useDeleteCommand()

  const copyToClipboard = async () => {
    const origin = window.origin
    await window.navigator.clipboard.writeText(`${origin}/api/public/apple-shortcuts/${command.hash}`)
  }

  return (
    <article className={'command-card'}>
      <div className={'command-card-heading'}>
        <div>
          <h2>{command.name}</h2>
          <button className={'command-hash'} type={'button'} onClick={copyToClipboard}>
            Copy scene URL
          </button>
        </div>
      </div>
      <div className={'command-actions'}>
        <button className={'primary-action'} type={'button'} onClick={() => runCommand({ hash: command.hash })}>
          Run
        </button>
        <button className={'secondary-action'} type={'button'} onClick={() => setIsEditing(true)}>
          Edit
        </button>
        <button
          className={'text-action danger-action'}
          type={'button'}
          onClick={() => {
            deleteCommand({ commandId: command.id })
          }}
        >
          Delete
        </button>
      </div>
      {isEditing && <UpdatableCommand commandId={command.id} />}
    </article>
  )
}
