type GetStreamDeckUrlProps = {
  macAddress: string
}

export function GetStreamDeckUrl({ macAddress }: GetStreamDeckUrlProps) {
  const copyToClipboard = async () => {
    const origin = window.origin
    await window.navigator.clipboard.writeText(`${origin}/api/public/stream-deck/toggle/${macAddress}`)
  }

  return (
    <button
      aria-label={'Copy to Clipboard'}
      className={'secondary-action stream-deck-copy-button'}
      type={'button'}
      onClick={copyToClipboard}
    >
      <svg aria-hidden={'true'} viewBox={'0 0 24 24'} fill={'none'}>
        <rect x={'8'} y={'8'} width={'12'} height={'13'} rx={'2'} stroke={'currentColor'} strokeWidth={'1.8'} />
        <path
          d={'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2'}
          stroke={'currentColor'}
          strokeWidth={'1.8'}
          strokeLinecap={'round'}
          strokeLinejoin={'round'}
        />
      </svg>
    </button>
  )
}
