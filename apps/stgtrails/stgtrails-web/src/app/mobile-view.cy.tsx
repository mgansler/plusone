import type { WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

import '../styles.css'

import { MobileView } from './mobile-view'

const FIXED_NOW = new Date(2025, 0, 2, 12)

describe('MobileView', () => {
  beforeEach(() => {
    cy.viewport(390, 844)
    cy.clock(FIXED_NOW.getTime())
  })

  it('navigates between days and updates the selected hour', () => {
    const weather = [1, 2, 3].map((day) => generateWeatherDay(new Date(2025, 0, day)))
    cy.mount(
      <section className="chart-card">
        <div className="chart-card-heading">
          <h3>Hour by Hour</h3>
        </div>
        <MobileView weather={weather} sunriseSunset={[]} threshold={0.3} />
      </section>,
    )

    cy.get('.svg-item svg').should('be.visible')
    assertVisibleDay(new Date(2025, 0, 2))
    cy.findByText('Selected time: 12:00').should('be.visible')

    cy.findByRole('button', { name: '← Wednesday' }).click()
    assertVisibleDay(new Date(2025, 0, 1))
    cy.findByRole('button', { name: '← Tuesday' }).should('be.disabled')

    cy.findByRole('button', { name: 'Today' }).click()
    assertVisibleDay(new Date(2025, 0, 2))
    cy.findByRole('button', { name: 'Friday →' }).click()
    assertVisibleDay(new Date(2025, 0, 3))
    cy.findByRole('button', { name: 'Saturday →' }).should('be.disabled')

    cy.findByRole('slider').then(($slider) => setSliderValue($slider[0] as HTMLInputElement, 18))
    cy.findByText('Selected time: 18:00').should('be.visible')
  })

  it('snaps the Hour by Hour heading to the top and fills the mobile viewport', () => {
    const weather = [1, 2, 3].map((day) => generateWeatherDay(new Date(2025, 0, day)))
    cy.mount(
      <section className="chart-card">
        <div className="chart-card-heading">
          <h3>Hour by Hour</h3>
        </div>
        <MobileView weather={weather} sunriseSunset={[]} threshold={0.3} />
      </section>,
    )

    cy.get('.chart-card-heading').should(($heading) => {
      expect(getComputedStyle($heading[0]).scrollSnapAlign).to.equal('start')
    })
    cy.get('.chart-card').should(($card) => {
      expect($card[0].getBoundingClientRect().height).to.be.at.least(window.innerHeight)
    })
    cy.get('.svg-container').should(($container) => {
      expect($container[0].getBoundingClientRect().height).to.be.greaterThan(window.innerHeight / 2)
    })
  })
})

function generateWeatherDay(date: Date): Array<WeatherDataResponseDto> {
  return Array.from({ length: 24 }, (_, hour) => {
    const time = new Date(date)
    time.setHours(hour)

    return {
      time: time.toISOString(),
      rain: hour % 2 === 0 ? 0.2 : 0,
      snowfall: 0,
      soilMoisture0To1cm: 0.3,
      soilMoisture1To3cm: 0.3,
      soilMoisture3To9cm: 0.3,
      soilMoisture9To27cm: 0.3,
      soilTemperature0cm: 8,
      soilTemperature6cm: 8,
      temperature2m: 8,
      windGusts10m: 0,
    }
  })
}

function assertVisibleDay(date: Date) {
  const formattedDate = date.toLocaleDateString('en')
  cy.get('.svg-item svg text').should(($labels) => {
    expect(Array.from($labels).some((label) => label.textContent?.includes(formattedDate))).to.equal(true)
  })
}

function setSliderValue(input: HTMLInputElement, value: number) {
  const appWindow = input.ownerDocument.defaultView
  const valueSetter = appWindow
    ? Object.getOwnPropertyDescriptor(appWindow.HTMLInputElement.prototype, 'value')?.set
    : undefined
  valueSetter?.call(input, value.toString())
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
