import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'

import {
  beginEnergyBootstrapFromOpenApi,
  beginEnergyLoginFromOpenApi,
  finishEnergyBootstrapFromOpenApi,
  finishEnergyLoginFromOpenApi,
} from '@plusone/energy-api-client'

import { AuthPanel } from './auth-panel'

const apiMocks = vi.hoisted(() => ({
  beginEnergyBootstrapFromOpenApi: vi.fn(),
  beginEnergyLoginFromOpenApi: vi.fn(),
  beginEnergyRecoveryFromOpenApi: vi.fn(),
  finishEnergyBootstrapFromOpenApi: vi.fn(),
  finishEnergyLoginFromOpenApi: vi.fn(),
  finishEnergyRecoveryFromOpenApi: vi.fn(),
  logoutEnergySessionFromOpenApi: vi.fn(),
}))

vi.mock('@simplewebauthn/browser', () => ({
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
}))

vi.mock('@plusone/energy-api-client', () => apiMocks)

describe('AuthPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('creates a passkey and displays the one-time recovery code', async () => {
    const user = userEvent.setup()
    const recoveryCode = 'recovery-code-that-is-long-enough-123456'
    vi.mocked(beginEnergyBootstrapFromOpenApi).mockResolvedValue({ options: { challenge: 'challenge' } })
    vi.mocked(startRegistration).mockResolvedValue({ id: 'new-passkey' } as never)
    vi.mocked(finishEnergyBootstrapFromOpenApi).mockResolvedValue({ authenticated: true, recoveryCode })
    const onAuthChanged = vi.fn().mockResolvedValue(undefined)

    render(
      <AuthPanel
        status={{ configured: true, initialized: false, authenticated: false }}
        onAuthChanged={onAuthChanged}
      />,
    )

    await user.type(screen.getByLabelText('Bootstrap-Code'), 'one-time-code-long-enough-for-server')
    await user.click(screen.getByRole('button', { name: 'Passkey einrichten' }))

    expect(await screen.findByText(recoveryCode)).toBeTruthy()
    expect(beginEnergyBootstrapFromOpenApi).toHaveBeenCalledWith({
      bootstrapCode: 'one-time-code-long-enough-for-server',
    })
    expect(finishEnergyBootstrapFromOpenApi).toHaveBeenCalledWith({
      credential: { id: 'new-passkey' },
    })
    expect(onAuthChanged).toHaveBeenCalledOnce()
  })

  it('starts a passkey assertion when an initialized account signs in', async () => {
    const user = userEvent.setup()
    vi.mocked(beginEnergyLoginFromOpenApi).mockResolvedValue({ options: { challenge: 'challenge' } })
    vi.mocked(startAuthentication).mockResolvedValue({ id: 'existing-passkey' } as never)
    vi.mocked(finishEnergyLoginFromOpenApi).mockResolvedValue({ authenticated: true })
    const onAuthChanged = vi.fn().mockResolvedValue(undefined)

    render(
      <AuthPanel
        status={{ configured: true, initialized: true, authenticated: false }}
        onAuthChanged={onAuthChanged}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Mit Passkey anmelden' }))

    await waitFor(() => expect(onAuthChanged).toHaveBeenCalledOnce())
    expect(finishEnergyLoginFromOpenApi).toHaveBeenCalledWith({
      credential: { id: 'existing-passkey' },
    })
  })
})
