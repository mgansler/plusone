import type { AxiosRequestConfig } from 'axios'

import { requestEnergyApi } from './request-energy-api'

export function customAxiosInstance<T>(config: AxiosRequestConfig): Promise<T> {
  const headers = new Headers(config.headers as HeadersInit | undefined)
  const body =
    config.data === undefined ? undefined : typeof config.data === 'string' ? config.data : JSON.stringify(config.data)
  const path = appendParams(config.url ?? '', config.params)

  return requestEnergyApi<T>(path, {
    method: config.method?.toUpperCase(),
    headers,
    ...(body === undefined ? {} : { body }),
    signal: config.signal as AbortSignal | undefined,
  })
}

function appendParams(path: string, params: unknown): string {
  if (typeof params !== 'object' || params === null) {
    return path
  }

  const url = new URL(path, 'http://localhost')
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue
    }
    for (const item of Array.isArray(value) ? value : [value]) {
      url.searchParams.append(key, String(item))
    }
  }
  return `${url.pathname}${url.search}`
}
