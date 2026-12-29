import { createFileRoute } from '@tanstack/react-router'

import { useValidatedCommandsList } from '@elgato/api-client'

import { CommandItem } from '../app/commands/command-item'
import { COMMAND_ID_DOES_NOT_EXIST, UpdatableCommand } from '../app/commands/updatable-command'

export const Route = createFileRoute('/commands')({
  component: RouteComponent,
})

function RouteComponent() {
  const { data } = useValidatedCommandsList()

  return (
    <div className={'page-stack secondary-page'}>
      <section className={'page-intro'}>
        <h1>Scenes</h1>
      </section>
      <section className={'page-section'} aria-label={'Saved scenes'}>
        {data?.commands.map((command) => (
          <CommandItem key={command.hash} command={command} />
        ))}
        {data?.commands.length === 0 && <div className={'empty-state'}>No scenes saved.</div>}
      </section>
      <section className={'form-card'}>
        <div className={'section-heading compact-heading'}>
          <h2>New scene</h2>
        </div>
        <UpdatableCommand commandId={COMMAND_ID_DOES_NOT_EXIST} />
      </section>
    </div>
  )
}
