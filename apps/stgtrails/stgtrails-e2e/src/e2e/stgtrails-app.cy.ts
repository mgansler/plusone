describe('stgtrails-web-e2e', () => {
  beforeEach(() =>
    cy.visit('/', {
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, 'languages', {
          value: ['en-US'],
        })
      },
    }),
  )

  it('renders the trail dashboard and its weather conditions', () => {
    cy.findByRole('combobox', { name: 'Area' }).should('be.visible')
    cy.findByRole('combobox', { name: 'Past days' }).should('be.visible')
    cy.get('#trail-conditions h2').should('be.visible')
    cy.get('#trail-conditions .rain-metric').should('be.visible')
    cy.get('#trail-conditions .chart-card svg').should('be.visible')
    cy.get('#trail-conditions .chart-card svg polyline[id=temperature]').should('exist')
  })

  it('should have a drop down with trail areas', () => {
    cy.findByRole('combobox', { name: 'Area' }).should('be.visible')

    cy.findByRole('combobox', { name: 'Area' }).select('Heslach West')
    cy.findByText('Klabuster').should('be.visible')
    cy.findByText('Saubuckel').should('be.visible')

    cy.findByRole('combobox', { name: 'Area' }).select('Heslach Ost')
    cy.findByText('Schwälblesklinge').should('be.visible')
    cy.findByText('Geilbahn').should('be.visible')

    cy.findByRole('combobox', { name: 'Area' }).select('Birkenkopf')
    cy.findByText('Mogli').should('be.visible')
    cy.findByText('King Louie').should('be.visible')

    cy.findByRole('combobox', { name: 'Area' }).select('Solitude')
    cy.findByText('Jojo').should('be.visible')
    cy.findByText('Äffle und Pferdle').should('be.visible')
  })

  it('scrolls to trail conditions after selecting a trail area on mobile', () => {
    cy.viewport(390, 844)

    cy.findByRole('combobox', { name: 'Area' }).then(($areaSelect) => {
      const select = $areaSelect[0] as HTMLSelectElement
      const nextOption = Array.from(select.options).find((option) => option.value !== select.value)
      if (!nextOption) {
        throw new Error('Expected another trail area option')
      }

      cy.intercept({ method: 'GET', pathname: '/api/weather', query: { trailAreaId: nextOption.value } }, (request) =>
        request.continue((response) => {
          response.setDelay(1500)
        }),
      ).as('selectedAreaWeather')
      cy.intercept(
        { method: 'GET', pathname: '/api/sunrise-sunset', query: { trailAreaId: nextOption.value } },
        (request) =>
          request.continue((response) => {
            response.setDelay(1500)
          }),
      ).as('selectedAreaSunriseSunset')
      cy.wrap($areaSelect).select(nextOption.value, { force: true })
    })

    cy.get('#trail-conditions .trail-dashboard-heading', { timeout: 1000 }).should(($heading) => {
      expect($heading[0].getBoundingClientRect().top).to.be.closeTo(12, 8)
      expect($heading[0].querySelector('.eyebrow')?.getBoundingClientRect().top).to.be.at.least(0)
    })
    cy.wait('@selectedAreaWeather')
    cy.wait('@selectedAreaSunriseSunset')

    cy.get('#trail-conditions .trail-dashboard-heading').should(($heading) => {
      expect($heading[0].getBoundingClientRect().top).to.be.closeTo(12, 8)
      expect($heading[0].querySelector('.eyebrow')?.getBoundingClientRect().top).to.be.at.least(0)
    })
    cy.get('#trail-conditions .chart-card svg').should(($svg) => {
      const bounds = $svg[0].getBoundingClientRect()
      expect(bounds.top).to.be.at.least(0)
      expect(bounds.bottom).to.be.at.most(844)
    })

    cy.window().then((win) => win.scrollTo({ top: 40, behavior: 'auto' }))
    cy.window()
      .its('scrollY')
      .should((scrollY) => expect(scrollY).to.be.closeTo(0, 2))
    cy.get('.dashboard-content').should(($dashboard) => {
      expect($dashboard[0].getBoundingClientRect().top).to.be.closeTo(0, 2)
    })
    cy.get('#filter-title').should(($title) => {
      const bounds = $title[0].getBoundingClientRect()
      expect(bounds.top).to.be.at.least(0)
      expect(bounds.bottom).to.be.at.most(844)
    })
    cy.window().then((win) => {
      const heading = win.document.querySelector('#trail-conditions .trail-dashboard-heading')
      expect(heading).to.not.equal(null)
      if (heading) {
        const target = win.scrollY + heading.getBoundingClientRect().top - 12
        win.scrollTo({ top: target + 40, behavior: 'auto' })
      }
    })
    cy.get('#trail-conditions .trail-dashboard-heading').should(($heading) => {
      expect($heading[0].getBoundingClientRect().top).to.be.closeTo(12, 8)
    })
  })

  it('should have a drop down to select past days', () => {
    cy.findByRole('combobox', { name: 'Past days' }).should('be.visible')

    cy.intercept({ method: 'GET', pathname: '/api/weather', query: { trailAreaId: '1', hours: '192' } }).as(
      'getWeatherPast5Days',
    )
    cy.intercept({ method: 'GET', pathname: '/api/sunrise-sunset', query: { trailAreaId: '1', days: '8' } }).as(
      'getSunriseSunsetPast5Days',
    )
    cy.findByRole('combobox', { name: 'Past days' }).select('5 days')
    cy.wait('@getWeatherPast5Days')
    cy.wait('@getSunriseSunsetPast5Days')

    cy.intercept({ method: 'GET', pathname: '/api/weather', query: { trailAreaId: '1', hours: '240' } }).as(
      'getWeatherPast7Days',
    )
    cy.intercept({ method: 'GET', pathname: '/api/sunrise-sunset', query: { trailAreaId: '1', days: '10' } }).as(
      'getSunriseSunsetPast7Days',
    )
    cy.findByRole('combobox', { name: 'Past days' }).select('7 days')
    cy.wait('@getWeatherPast7Days')
    cy.wait('@getSunriseSunsetPast7Days')
  })
})
