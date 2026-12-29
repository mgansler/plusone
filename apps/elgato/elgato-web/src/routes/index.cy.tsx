import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'

import { routeTree } from '../routeTree.gen'

const devices = [
  { macAddress: 'aa:aa:aa:aa:aa:aa', displayName: 'Desk Light' },
  { macAddress: 'bb:bb:bb:bb:bb:bb', displayName: 'Window Light' },
  { macAddress: 'cc:cc:cc:cc:cc:cc', displayName: 'Shelf Light' },
]

function mountHome() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: 0, refetchOnWindowFocus: false, staleTime: 30_000 } },
  })

  return cy.mount(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createRouter({ routeTree })} history={createMemoryHistory({ initialEntries: ['/'] })} />
    </QueryClientProvider>,
  )
}

describe('Home device order', () => {
  beforeEach(() => {
    window.localStorage.removeItem('elgato-home-device-order')
    cy.intercept('GET', '/api/devices', { body: { devices } }).as('deviceList')
    cy.intercept('GET', '/api/devices/*', {
      body: {
        macAddress: devices[0].macAddress,
        displayName: devices[0].displayName,
        details: { productName: 'Ring Light', deviceType: 'RingLight', displayName: devices[0].displayName },
        state: { on: true },
        lastSeen: null,
      },
    })
    mountHome()
    cy.wait('@deviceList')
  })

  it('edits the order under Settings and persists it while Home stays free of sorting controls', () => {
    cy.findByRole('link', { name: 'View Desk Light details' }).should('exist')
    cy.get('.power-toggle').should('have.length', 3).first().should('have.attr', 'aria-label', 'Turn off')
    cy.findByRole('button', { name: 'Move Desk Light up' }).should('not.exist')
    cy.findByRole('button', { name: 'Weitere Optionen' }).should('not.exist')

    cy.findByRole('link', { name: 'Settings' }).click()
    cy.findByRole('heading', { name: 'Home device order' }).should('exist')
    cy.findByRole('button', { name: 'Move Desk Light up' }).should('be.disabled')
    cy.findByRole('button', { name: 'Move Shelf Light down' }).should('be.disabled')
    cy.findByRole('button', { name: 'Move Desk Light down' }).focus().should('have.focus').click()
    cy.get('.device-order-name').should(($names) => {
      expect([...$names].map((name) => name.textContent)).to.deep.equal(['Window Light', 'Desk Light', 'Shelf Light'])
    })
    cy.window()
      .its('localStorage')
      .invoke('getItem', 'elgato-home-device-order')
      .should('equal', '["bb:bb:bb:bb:bb:bb","aa:aa:aa:aa:aa:aa","cc:cc:cc:cc:cc:cc"]')

    cy.findByRole('link', { name: 'Home' }).click()
    cy.findByRole('button', { name: 'Move Desk Light up' }).should('not.exist')
    cy.get('.device-card h3').should(($headings) => {
      expect([...$headings].map((heading) => heading.textContent)).to.deep.equal([
        'Window Light',
        'Desk Light',
        'Shelf Light',
      ])
    })

    cy.then(() => mountHome())
    cy.wait('@deviceList')
    cy.get('.device-card h3').should(($headings) => {
      expect([...$headings].map((heading) => heading.textContent)).to.deep.equal([
        'Window Light',
        'Desk Light',
        'Shelf Light',
      ])
    })
    cy.findByRole('button', { name: 'Move Desk Light up' }).should('not.exist')
  })
})
