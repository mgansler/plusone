/// <reference lib="webworker" />

import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ revision: string | null; url: string }>
}

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

self.addEventListener('push', (event) => {
  let payload: { title?: string; body?: string; url?: string } = {}
  try {
    payload = event.data?.json() as typeof payload
  } catch {
    payload.body = event.data?.text()
  }

  event.waitUntil(
    self.registration.showNotification(payload.title ?? 'Zeit zum Ablesen', {
      body: payload.body ?? 'Erfasse diesen Monat deine Strom- und Gaszählerstände.',
      icon: '/icon.svg',
      badge: '/icon.svg',
      data: { url: payload.url ?? '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(String(event.notification.data?.url ?? '/'), self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const existingClient = clients.find((client) => client.url === url)
      if (existingClient && 'focus' in existingClient) {
        return existingClient.focus()
      }
      return self.clients.openWindow(url)
    }),
  )
})
