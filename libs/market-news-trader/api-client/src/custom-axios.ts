import type { AxiosRequestConfig } from 'axios'
import axios from 'axios'

export async function customAxiosInstance<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await axios.request<T>({ ...config, baseURL: config.baseURL ?? '' })
  return response.data
}
