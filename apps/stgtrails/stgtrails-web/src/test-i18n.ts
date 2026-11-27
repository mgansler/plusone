import type { BackendModule } from 'i18next'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

// Vite serves public translation files as URLs in component tests.
// eslint-disable-next-line @nx/enforce-module-boundaries
import enTranslationUrl from '/locales/en/translation.json?url'

i18n
  .use({
    type: 'backend',
    read: (_language, namespace, callback) => {
      fetch(enTranslationUrl)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Failed to load en/${namespace}: ${response.status}`)
          }

          return response.json()
        })
        .then((translations) => callback(null, translations))
        .catch((error) => callback(error, null))
    },
  } as BackendModule)
  .use(initReactI18next)
  .init({
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  })
