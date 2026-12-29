export const DEVICE_ORDER_STORAGE_KEY = 'elgato-home-device-order'

type DeviceWithMacAddress = {
  macAddress: string
}

type ReconciledDeviceOrder<TDevice> = {
  devices: Array<TDevice>
  macAddresses: Array<string>
}

function getLocalStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function loadDeviceOrder(storage: Storage | null = getLocalStorage()): Array<string> {
  try {
    const storedOrder = storage?.getItem(DEVICE_ORDER_STORAGE_KEY)
    if (!storedOrder) {
      return []
    }

    const parsed: unknown = JSON.parse(storedOrder)
    if (!Array.isArray(parsed)) {
      return []
    }

    return [
      ...new Set(
        parsed.filter((macAddress): macAddress is string => typeof macAddress === 'string' && macAddress.length > 0),
      ),
    ]
  } catch {
    return []
  }
}

export function reconcileDeviceOrder<TDevice extends DeviceWithMacAddress>(
  devices: ReadonlyArray<TDevice>,
  preferredMacAddresses: ReadonlyArray<string>,
): ReconciledDeviceOrder<TDevice> {
  const devicesByMacAddress = new Map<string, TDevice>()
  for (const device of devices) {
    if (!devicesByMacAddress.has(device.macAddress)) {
      devicesByMacAddress.set(device.macAddress, device)
    }
  }

  const orderedDevices: Array<TDevice> = []
  const orderedMacAddresses = new Set<string>()

  for (const macAddress of preferredMacAddresses) {
    const device = devicesByMacAddress.get(macAddress)
    if (device && !orderedMacAddresses.has(macAddress)) {
      orderedDevices.push(device)
      orderedMacAddresses.add(macAddress)
    }
  }

  for (const device of devices) {
    if (!orderedMacAddresses.has(device.macAddress)) {
      orderedDevices.push(device)
      orderedMacAddresses.add(device.macAddress)
    }
  }

  return {
    devices: orderedDevices,
    macAddresses: orderedDevices.map(({ macAddress }) => macAddress),
  }
}

export function moveDeviceOrder(
  macAddresses: ReadonlyArray<string>,
  macAddress: string,
  direction: -1 | 1,
): Array<string> {
  const currentIndex = macAddresses.indexOf(macAddress)
  const nextIndex = currentIndex + direction

  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= macAddresses.length) {
    return [...macAddresses]
  }

  const nextOrder = [...macAddresses]
  const movedMacAddress = nextOrder[currentIndex]
  nextOrder[currentIndex] = nextOrder[nextIndex]
  nextOrder[nextIndex] = movedMacAddress
  return nextOrder
}

export function saveDeviceOrder(
  macAddresses: ReadonlyArray<string>,
  storage: Storage | null = getLocalStorage(),
): boolean {
  try {
    if (!storage) {
      return false
    }

    storage.setItem(DEVICE_ORDER_STORAGE_KEY, JSON.stringify([...new Set(macAddresses)]))
    return true
  } catch {
    return false
  }
}
