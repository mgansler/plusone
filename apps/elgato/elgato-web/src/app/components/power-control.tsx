import { Lightbulb } from '../icons'

type PowerControlProps = {
  state: 'on' | 'off'
  onClick: () => void
  disabled?: boolean
}

export function PowerControl({ state, onClick, disabled = false }: PowerControlProps) {
  return (
    <button
      type={'button'}
      className={`power-toggle ${state === 'on' ? 'is-on' : 'is-off'}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={state === 'on' ? 'Turn off' : 'Turn on'}
      aria-pressed={state === 'on'}
    >
      <Lightbulb variant={state === 'on' ? 'solid' : 'outline'} />
    </button>
  )
}
