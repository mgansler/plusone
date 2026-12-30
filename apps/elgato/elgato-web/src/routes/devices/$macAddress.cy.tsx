import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'

import { routeTree } from '../../routeTree.gen'

describe('DeviceDetails', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 0, refetchOnWindowFocus: false, staleTime: 30_000 } },
    })

    // The Router also mounts the DeviceList component, but we do not care about this for this test.
    cy.intercept('GET', '/api/devices', { body: { devices: [] } })
  })

  it('should update the power state optimistically', () => {
    let isOn = false
    cy.intercept('GET', '/api/devices/ma:ca:dd:re:ss', (request) => {
      request.reply({ fixture: isOn ? 'lights.on.json' : 'lights.off.json' })
    }).as('deviceDetails')

    cy.mount(
      <QueryClientProvider client={queryClient}>
        <RouterProvider
          router={createRouter({ routeTree })}
          history={createMemoryHistory({ initialEntries: ['/devices/ma:ca:dd:re:ss'] })}
        />
      </QueryClientProvider>,
    )

    cy.wait('@deviceDetails')

    cy.intercept('PUT', '/api/devices/ma:ca:dd:re:ss/power-state', (request) => {
      expect(request.body).to.deep.equal({ on: true })
      isOn = true
      request.reply({ delay: 500, statusCode: 200 })
    }).as('setPowerState')

    cy.findByRole('button', { name: 'Turn on' }).click()
    cy.findByText('On').should('be.visible')
    cy.findByRole('button', { name: 'Turn off' }).should('be.disabled').and('have.attr', 'aria-pressed', 'true')

    cy.wait('@setPowerState')
    cy.findByRole('button', { name: 'Turn off' }).should('not.be.disabled')
  })

  it('should roll back an optimistic power state when the request fails', () => {
    cy.intercept('GET', '/api/devices/ma:ca:dd:re:ss', { fixture: 'lights.off.json' }).as('deviceDetails')

    cy.mount(
      <QueryClientProvider client={queryClient}>
        <RouterProvider
          router={createRouter({ routeTree })}
          history={createMemoryHistory({ initialEntries: ['/devices/ma:ca:dd:re:ss'] })}
        />
      </QueryClientProvider>,
    )

    cy.wait('@deviceDetails')

    cy.intercept('PUT', '/api/devices/ma:ca:dd:re:ss/power-state', { delay: 500, statusCode: 500 }).as('setPowerState')
    cy.findByRole('button', { name: 'Turn on' }).click()
    cy.findByRole('button', { name: 'Turn off' }).should('be.disabled').and('have.attr', 'aria-pressed', 'true')

    cy.wait('@setPowerState')
    cy.findByRole('button', { name: 'Turn on' }).should('not.be.disabled').and('have.attr', 'aria-pressed', 'false')
    cy.findByRole('alert').should('contain.text', 'Unable to update power state')
  })
})
