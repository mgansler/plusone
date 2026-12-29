import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { UpdatableDisplayName } from './updateable-display-name'

describe('UpdatableDisplayName', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 0, refetchOnWindowFocus: false, staleTime: 30_000 } },
    })
  })

  it('should allow updating the display name', () => {
    cy.intercept('GET', '/api/devices/ma:ca:dd:re:ss', { fixture: 'display-name.old.json' }).as('deviceDetailsOld')

    cy.mount(
      <QueryClientProvider client={queryClient}>
        <UpdatableDisplayName deviceId={'ma:ca:dd:re:ss'} />
      </QueryClientProvider>,
    )

    cy.wait('@deviceDetailsOld')

    cy.intercept('PUT', '/api/devices/ma:ca:dd:re:ss/display-name', { statusCode: 200 }).as('updateName')
    cy.intercept('GET', '/api/devices/ma:ca:dd:re:ss', { fixture: 'display-name.new.json' }).as('deviceDetailsNew')
    cy.findByRole('button', { name: 'Edit name' }).click()
    cy.findByRole('heading').should('not.exist')
    cy.findByRole('textbox', { name: 'Device name' }).clear().type(' New Name ')
    cy.findByRole('button', { name: 'Save' }).click()

    cy.wait('@updateName').its('request.body').should('deep.equal', { displayName: 'New Name' })
    cy.wait('@deviceDetailsNew')
    cy.findByRole('heading', { name: 'New Name' }).should('be.visible')
  })

  it('should force editing display name when empty', () => {
    cy.intercept('GET', '/api/devices/ma:ca:dd:re:ss', { fixture: 'display-name.empty.json' }).as('deviceDetailsEmpty')

    cy.mount(
      <QueryClientProvider client={queryClient}>
        <UpdatableDisplayName deviceId={'ma:ca:dd:re:ss'} />
      </QueryClientProvider>,
    )

    cy.wait('@deviceDetailsEmpty')

    cy.findByRole('textbox').should('be.visible')
  })
})
