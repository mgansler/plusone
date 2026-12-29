import { convert } from 'colvertize'

type LightStripProps = {
  hue?: number
  saturation?: number
  brightness?: number
  setColor: (color: string) => void
}

export function LightColorPicker({ hue = 0, saturation = 0, brightness = 0, setColor }: LightStripProps) {
  const color = convert({ h: hue, s: saturation / 100, l: brightness / 100 }, 'css-hex')

  return (
    <input
      aria-label={'Choose light color'}
      className={'color-picker'}
      type={'color'}
      value={color}
      onChange={(event) => {
        setColor(event.target.value)
      }}
    />
  )
}
