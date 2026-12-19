import { EnergyApiError } from './lib/energy-api-error'

export async function requestEnergyApi<T>(path: string, init?: RequestInit): Promise<T> {
  const apiPath = path.startsWith('/api/') ? path : `/api/${path.replace(/^\//, '')}`
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const response = await fetch(apiPath, {
    ...init,
    credentials: 'same-origin',
    headers,
  })

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined)
    const message =
      typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
        ? body.message
        : `Energy API request failed with status ${response.status}`
    throw new EnergyApiError(message, response.status, body)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}
