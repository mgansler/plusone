import { Lightbulb } from '../icons'

type PowerControlProps = {
  state: 'on' | 'off'
  onClick: () => void
}

export function PowerControl({ state, onClick }: PowerControlProps) {
  return (
    <button
      type={'button'}
      className={`power-toggle ${state === 'on' ? 'is-on' : 'is-off'}`}
      onClick={onClick}
      aria-label={state === 'on' ? 'Turn off' : 'Turn on'}
      aria-pressed={state === 'on'}
    >
      <Lightbulb variant={state === 'on' ? 'solid' : 'outline'} />
    </button>
  )
}
