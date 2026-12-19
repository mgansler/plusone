import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { useState } from 'react'

import {
  beginEnergyBootstrapFromOpenApi,
  beginEnergyLoginFromOpenApi,
  beginEnergyRecoveryFromOpenApi,
  finishEnergyBootstrapFromOpenApi,
  finishEnergyLoginFromOpenApi,
  finishEnergyRecoveryFromOpenApi,
  logoutEnergySessionFromOpenApi,
  type EnergyPasskeyCredentialDto,
  type EnergyAuthStatusDto,
} from '@plusone/energy-api-client'

type Props = {
  status: EnergyAuthStatusDto
  onAuthChanged: () => Promise<void>
}

export function AuthPanel({ status, onAuthChanged }: Props) {
  const [bootstrapCode, setBootstrapCode] = useState('')
  const [recoveryInput, setRecoveryInput] = useState('')
  const [recoveryMode, setRecoveryMode] = useState(false)
  const [newRecoveryCode, setNewRecoveryCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleBootstrap() {
    setError('')
    setBusy(true)
    try {
      const { options } = await beginEnergyBootstrapFromOpenApi({ bootstrapCode: bootstrapCode.trim() })
      const credential = await startRegistration({ optionsJSON: options as never })
      const result = await finishEnergyBootstrapFromOpenApi({
        credential: credential as unknown as EnergyPasskeyCredentialDto,
      })
      setBootstrapCode('')
      setNewRecoveryCode(result.recoveryCode ?? '')
      await onAuthChanged()
    } catch (caught) {
      setError(getAuthError(caught))
    } finally {
      setBusy(false)
    }
  }

  async function handleLogin() {
    setError('')
    setBusy(true)
    try {
      const { options } = await beginEnergyLoginFromOpenApi()
      const credential = await startAuthentication({ optionsJSON: options as never })
      await finishEnergyLoginFromOpenApi({
        credential: credential as unknown as EnergyPasskeyCredentialDto,
      })
      await onAuthChanged()
    } catch (caught) {
      setError(getAuthError(caught))
    } finally {
      setBusy(false)
    }
  }

  async function handleRecovery() {
    setError('')
    setBusy(true)
    try {
      const { options } = await beginEnergyRecoveryFromOpenApi({ recoveryCode: recoveryInput.trim() })
      const credential = await startRegistration({ optionsJSON: options as never })
      const result = await finishEnergyRecoveryFromOpenApi({
        credential: credential as unknown as EnergyPasskeyCredentialDto,
      })
      setRecoveryInput('')
      setNewRecoveryCode(result.recoveryCode ?? '')
      await onAuthChanged()
    } catch (caught) {
      setError(getAuthError(caught))
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    setError('')
    setBusy(true)
    try {
      await logoutEnergySessionFromOpenApi()
      await onAuthChanged()
    } catch (caught) {
      setError(getAuthError(caught))
    } finally {
      setBusy(false)
    }
  }

  if (newRecoveryCode) {
    return (
      <section className="auth-panel recovery-code-panel" aria-labelledby="recovery-code-title">
        <p className="eyebrow muted">ZUGANG WIEDERHERSTELLEN</p>
        <h2 id="recovery-code-title">Neuen Code sicher aufbewahren</h2>
        <p>Dieser Code wird nur jetzt angezeigt. Er ersetzt deinen bisherigen Wiederherstellungscode.</p>
        <code className="recovery-code">{newRecoveryCode}</code>
        <button className="button button-dark" type="button" onClick={() => setNewRecoveryCode('')}>
          Code sicher notiert
        </button>
      </section>
    )
  }

  if (!status.configured) {
    return (
      <section className="auth-panel" aria-labelledby="auth-setup-title">
        <p className="eyebrow muted">SYNCHRONISIERUNG</p>
        <h2 id="auth-setup-title">Anmeldung noch nicht eingerichtet</h2>
        <p>
          Die Serverkonfiguration für Passkeys oder den einmaligen Bootstrap-Code fehlt. Deine Messwerte bleiben lokal
          verfügbar.
        </p>
      </section>
    )
  }

  if (status.authenticated) {
    return (
      <section className="auth-panel auth-session-panel" aria-label="Anmeldestatus">
        <p>Mit Passkey angemeldet. Geräteabgleich ist aktiv.</p>
        <button className="button button-light" type="button" disabled={busy} onClick={() => void handleLogout()}>
          Abmelden
        </button>
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
      </section>
    )
  }

  return (
    <section className="auth-panel" aria-labelledby="auth-title">
      <p className="eyebrow muted">SICHERER GERÄTEABGLEICH</p>
      <h2 id="auth-title">{status.initialized ? 'Mit Passkey anmelden' : 'Passkey einrichten'}</h2>
      <p>
        {status.initialized
          ? 'Melde dich an, um deine lokalen Zählerstände mit deinem Server abzugleichen.'
          : 'Gib den einmaligen Bootstrap-Code ein, den du für den Server gesetzt hast.'}
      </p>

      {!status.initialized ? (
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleBootstrap()
          }}
        >
          <label>
            Bootstrap-Code
            <input
              type="password"
              autoComplete="off"
              value={bootstrapCode}
              onChange={(event) => setBootstrapCode(event.target.value)}
              required
              minLength={32}
            />
          </label>
          <button className="button button-dark" type="submit" disabled={busy || bootstrapCode.length < 32}>
            {busy ? 'Wird eingerichtet …' : 'Passkey einrichten'}
          </button>
        </form>
      ) : recoveryMode ? (
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleRecovery()
          }}
        >
          <label>
            Wiederherstellungscode
            <input
              type="password"
              autoComplete="off"
              value={recoveryInput}
              onChange={(event) => setRecoveryInput(event.target.value)}
              required
              minLength={32}
            />
          </label>
          <button className="button button-dark" type="submit" disabled={busy || recoveryInput.length < 32}>
            {busy ? 'Wird wiederhergestellt …' : 'Zugang zurücksetzen'}
          </button>
          <button className="button button-light" type="button" onClick={() => setRecoveryMode(false)}>
            Zur Passkey-Anmeldung
          </button>
        </form>
      ) : (
        <div className="auth-form">
          <button className="button button-dark" type="button" disabled={busy} onClick={() => void handleLogin()}>
            {busy ? 'Passkey wird geprüft …' : 'Mit Passkey anmelden'}
          </button>
          <button className="button button-light" type="button" disabled={busy} onClick={() => setRecoveryMode(true)}>
            Passkey verloren?
          </button>
        </div>
      )}

      {error && (
        <p className="feedback error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function getAuthError(error: unknown): string {
  if (error instanceof Error && error.name === 'NotAllowedError') {
    return 'Die Passkey-Anfrage wurde abgebrochen oder nicht bestätigt.'
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Die Anmeldung konnte nicht abgeschlossen werden.'
}
