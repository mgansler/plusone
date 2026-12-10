import { daysAgo, unique } from '../support/commands'

describe('trail care', () => {
  let area: string
  let alias: string

  beforeEach(() => {
    area = unique('Heslach')
    alias = unique('Klabi')
    cy.createTrailArea(area, [
      { name: 'Klabuster', aliases: [alias] },
      { name: 'Saubuckel' },
      { name: 'Schwälblesklinge' },
    ]).then(([klabuster, saubuckel]) => {
      cy.loginAs('crew')
      cy.createCareEntry(klabuster.id, { type: 'SWEPT', performedAt: daysAgo(1) })
      cy.createCareEntry(saubuckel.id, { type: 'SWEPT', performedAt: daysAgo(3) })
    })
    cy.visit('/')
  })

  /** Trails share names across the areas of other tests, so always look inside this test's area */
  function inArea() {
    return cy.findByRole('heading', { name: area }).parent()
  }

  function trailRow(name: string) {
    return inArea().findByText(name).closest('.trail-row')
  }

  it('shows the traffic light per trail', () => {
    trailRow('Klabuster').should('have.attr', 'data-status', 'GREEN').and('contain.text', 'Gestern gefegt')
    trailRow('Saubuckel').should('have.attr', 'data-status', 'YELLOW').and('contain.text', 'Vor 3 Tagen gefegt')
    trailRow('Schwälblesklinge').should('have.attr', 'data-status', 'RED').and('contain.text', 'Noch nie gefegt')
  })

  it('sweeps a trail with one tap and undoes it', () => {
    inArea().findByRole('button', { name: 'Schwälblesklinge jetzt als gefegt eintragen' }).click()

    cy.findByText('Gefegt eingetragen: Schwälblesklinge').should('be.visible')
    trailRow('Schwälblesklinge').should('have.attr', 'data-status', 'GREEN').and('contain.text', 'Heute gefegt')

    cy.findByRole('button', { name: 'Rückgängig' }).click()
    cy.findByText('Rückgängig gemacht').should('be.visible')
    trailRow('Schwälblesklinge').should('have.attr', 'data-status', 'RED').and('contain.text', 'Noch nie gefegt')
  })

  it('hides the undo after the countdown', () => {
    inArea().findByRole('button', { name: 'Saubuckel jetzt als gefegt eintragen' }).click()
    cy.findByRole('button', { name: 'Rückgängig' }).should('be.visible')

    // The countdown runs for 10 seconds
    cy.get('.toast-undo', { timeout: 12_000 }).should('not.exist')
    trailRow('Saubuckel').should('have.attr', 'data-status', 'GREEN')
  })

  it('finds trails by alias', () => {
    cy.findByRole('searchbox', { name: 'Trail nach Name suchen' }).type(alias.toLowerCase())
    cy.findByText(`auch „${alias}“`).should('be.visible')
    cy.findAllByText('Klabuster').should('have.length', 1)
    cy.findByText('Saubuckel').should('not.exist')
  })

  it('reports a dangerous obstacle from yesterday on the trail page', () => {
    trailRow('Saubuckel').findByRole('link', { name: 'Saubuckel' }).click()
    cy.findByRole('heading', { name: 'Saubuckel' }).should('be.visible')

    cy.findByText('Kontrollmeldung mit Arbeit oder weiteren Angaben').click()
    cy.findByRole('radio', { name: 'Gefährlich oder blockiert' }).check({ force: true })
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', {
      timeZone: 'Europe/Berlin',
    })
    cy.findByLabelText('Datum (optional)').type(yesterday)
    cy.findByLabelText('Dein Name (optional)').type('Mia')
    cy.findByLabelText('Kommentar (optional)').type('Buche nach dem Steinfeld')
    cy.findByRole('button', { name: 'Kontrollmeldung speichern' }).click()

    cy.findByText('Kontrollmeldung gespeichert: Saubuckel').should('be.visible')
    cy.findByRole('heading', { name: 'Pflegelog' })
      .next('ol')
      .children()
      .first()
      .should('contain.text', 'Kontrolle · Gefährlich oder blockiert')
      .and('contain.text', 'Buche nach dem Steinfeld')
      .and('contain.text', 'Mia')

    // A reported obstacle does not count as sweeping
    cy.findByText('Vor 3 Tagen gefegt').should('be.visible')

    cy.findByRole('button', { name: 'Zurück zur Übersicht' }).click()
    trailRow('Saubuckel')
      .should('have.attr', 'data-status', 'RED')
      .and('contain.text', 'Gestern: Kontrolliert')
      .and('contain.text', 'Gestern: Buche nach dem Steinfeld')
  })

  it('sweeps from the trail page', () => {
    trailRow('Schwälblesklinge').findByRole('link', { name: 'Schwälblesklinge' }).click()
    cy.findByRole('button', { name: 'Heute gefegt' }).click()

    cy.findByRole('img', { name: 'frisch gefegt' }).should('have.text', '0')
    cy.findByRole('heading', { name: 'Pflegelog' }).next('ol').children().should('have.length', 1)
  })
})
