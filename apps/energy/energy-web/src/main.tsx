import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'

import App from './app/app'
import './styles.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Das App-Element fehlt.')
}

registerSW({ immediate: true })

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
