import { loadDeviceOrder, moveDeviceOrder, reconcileDeviceOrder, saveDeviceOrder } from './device-order'

describe('device order', () => {
  const devices = [
    { macAddress: 'aa', displayName: 'First' },
    { macAddress: 'bb', displayName: 'Second' },
    { macAddress: 'cc', displayName: 'Third' },
  ]

  it('keeps saved devices first, appends new devices, and removes stale and duplicate entries', () => {
    const result = reconcileDeviceOrder(devices, ['bb', 'missing', 'aa', 'bb'])

    expect(result.devices.map(({ macAddress }) => macAddress)).toEqual(['bb', 'aa', 'cc'])
    expect(result.macAddresses).toEqual(['bb', 'aa', 'cc'])
  })

  it('uses API order when there is no usable saved preference', () => {
    expect(reconcileDeviceOrder(devices, []).devices).toEqual(devices)
    expect(reconcileDeviceOrder(devices, ['removed']).devices).toEqual(devices)
  })

  it('moves an item by one position and leaves boundary or unknown items unchanged', () => {
    expect(moveDeviceOrder(['aa', 'bb', 'cc'], 'bb', -1)).toEqual(['bb', 'aa', 'cc'])
    expect(moveDeviceOrder(['aa', 'bb', 'cc'], 'bb', 1)).toEqual(['aa', 'cc', 'bb'])
    expect(moveDeviceOrder(['aa', 'bb', 'cc'], 'aa', -1)).toEqual(['aa', 'bb', 'cc'])
    expect(moveDeviceOrder(['aa', 'bb', 'cc'], 'cc', 1)).toEqual(['aa', 'bb', 'cc'])
    expect(moveDeviceOrder(['aa', 'bb', 'cc'], 'unknown', 1)).toEqual(['aa', 'bb', 'cc'])
  })

  it('loads a valid MAC-address list and ignores invalid stored values', () => {
    const storage = { getItem: vi.fn().mockReturnValue('["bb", "aa", "bb", 4, ""]') } as unknown as Storage

    expect(loadDeviceOrder(storage)).toEqual(['bb', 'aa'])
    expect(loadDeviceOrder({ getItem: () => '{invalid' } as unknown as Storage)).toEqual([])
    expect(
      loadDeviceOrder({
        getItem: () => {
          throw new Error('Storage unavailable')
        },
      } as unknown as Storage),
    ).toEqual([])
    expect(loadDeviceOrder(null)).toEqual([])
  })

  it('saves the order and gracefully handles unavailable or failing storage', () => {
    const setItem = vi.fn()
    const storage = { setItem } as unknown as Storage

    expect(saveDeviceOrder(['bb', 'aa'], storage)).toBe(true)
    expect(setItem).toHaveBeenCalledWith('elgato-home-device-order', '["bb","aa"]')
    expect(saveDeviceOrder(['bb', 'aa'], null)).toBe(false)
    expect(
      saveDeviceOrder(['bb', 'aa'], {
        setItem: () => {
          throw new Error('Storage unavailable')
        },
      } as unknown as Storage),
    ).toBe(false)
  })
})
