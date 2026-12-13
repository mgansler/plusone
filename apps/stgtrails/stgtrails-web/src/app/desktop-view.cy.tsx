import i18n from 'i18next'
import type { ReactNode } from 'react'

import type { SunriseSunsetResponseDto, WeatherDataResponseDto } from '@plusone/stgtrails-api-client'

import '../styles.css'

import { DesktopView } from './desktop-view'
import { Frame } from './svg/frame'
import { RainPerHour } from './svg/rain-per-hour'

const FIXED_NOW = new Date(2025, 0, 2, 12)

describe('DesktopView', () => {
  beforeEach(() => cy.clock(FIXED_NOW.getTime()))
  afterEach(() => cy.then(() => i18n.changeLanguage('en')))

  it('fills precipitation time slots without gaps in sparse and dense charts', () => {
    const assertBarsFillSlots = (pointCount: number) => {
      const start = Date.UTC(2025, 0, 1)
      const weather = Array.from({ length: pointCount }, (_, index) => ({
        time: new Date(start + index * 60 * 60 * 1_000).toISOString(),
        rain: index % 2 === 1 ? 2.3 : 0,
        snowfall: index % 2 === 0 ? (index === 0 ? 3.22 : 1.82) : index === 1 ? 0.4 : 0,
        soilMoisture0To1cm: 0.3,
        soilMoisture1To3cm: 0.3,
        soilMoisture3To9cm: 0.3,
        soilMoisture9To27cm: 0.3,
        soilTemperature0cm: 0,
        soilTemperature6cm: 0,
        temperature2m: 0,
        windGusts10m: 0,
      }))

      cy.mount(
        (
          <svg viewBox="0 0 980 600">
            <RainPerHour weather={weather} sliderIndex={0} />
          </svg>
        ) as ReactNode,
      )

      cy.get('rect[id^=rain-per-hour], rect[id^=snowfall-per-hour]')
        .should('have.length', pointCount + 1)
        .then((bars) => {
          const intervals = Array.from(bars, (bar) => {
            const left = Number(bar.getAttribute('x'))
            return { left, right: left + Number(bar.getAttribute('width')) }
          }).sort((first, second) => first.left - second.left)

          expect(intervals[0].left).to.be.at.least(0)
          expect(intervals[intervals.length - 1].right).to.be.at.most(980)
          for (let index = 1; index < intervals.length; index++) {
            expect(intervals[index].left).to.be.closeTo(intervals[index - 1].right, 0.000001)
          }
        })

      const expectedHalfSlotWidth = 980 / (pointCount - 1) / 2
      cy.get('rect[id^=rain-per-hour]')
        .eq(0)
        .invoke('attr', 'width')
        .then((width) => expect(Number(width)).to.be.closeTo(expectedHalfSlotWidth, 0.000001))
      cy.get('rect[id^=snowfall-per-hour]')
        .eq(1)
        .invoke('attr', 'width')
        .then((width) => expect(Number(width)).to.be.closeTo(expectedHalfSlotWidth, 0.000001))
    }

    assertBarsFillSlots(3)
    assertBarsFillSlots(120)
  })

  it('rounds only the outside bottom corners of precipitation bars', () => {
    const weather = generateWeatherData()
      .slice(0, 3)
      .map((dataPoint) => ({ ...dataPoint, rain: 1, snowfall: 1 }))

    cy.mount(
      (
        <svg viewBox="0 0 980 600">
          <RainPerHour weather={weather} sliderIndex={0} />
        </svg>
      ) as ReactNode,
    )

    cy.get('clipPath[id^=precipitation-clip] path')
      .should('have.length', 2)
      .then((paths) => {
        const [left, right] = Array.from(paths) as unknown as Array<SVGPathElement>
        const leftBounds = left.getBBox()
        const rightBounds = right.getBBox()

        expect(left.isPointInFill({ x: leftBounds.x + 0.1, y: leftBounds.y + 0.1 })).to.equal(true)
        expect(left.isPointInFill({ x: leftBounds.x + 0.1, y: leftBounds.y + leftBounds.height - 0.1 })).to.equal(false)
        expect(left.isPointInFill({ x: leftBounds.x + 10, y: leftBounds.y + leftBounds.height - 0.1 })).to.equal(true)

        expect(right.isPointInFill({ x: rightBounds.x + rightBounds.width - 0.1, y: rightBounds.y + 0.1 })).to.equal(
          true,
        )
        expect(
          right.isPointInFill({
            x: rightBounds.x + rightBounds.width - 0.1,
            y: rightBounds.y + rightBounds.height - 0.1,
          }),
        ).to.equal(false)
        expect(
          right.isPointInFill({
            x: rightBounds.x + rightBounds.width - 10,
            y: rightBounds.y + rightBounds.height - 0.1,
          }),
        ).to.equal(true)
      })
  })

  it('keeps the first day label without drawing separators over the outer frame', () => {
    const timestamps = [new Date(2025, 0, 1), new Date(2025, 0, 2), new Date(2025, 0, 3)]

    cy.mount(
      (
        <svg viewBox="0 0 980 600">
          <Frame timestamps={timestamps} sunriseSunset={[]} />
        </svg>
      ) as ReactNode,
    )

    cy.get('line')
      .should('have.length', 1)
      .then((lines) => expect(Number(lines[0].getAttribute('x1'))).to.be.closeTo(490, 0.000001))
    cy.get('svg text').should(($labels) => {
      expect(
        Array.from($labels).some((label) => label.textContent?.includes(timestamps[0].toLocaleDateString('en'))),
      ).to.equal(true)
    })
  })

  it('formats day labels using the active language instead of the browser default', () => {
    const date = new Date(2025, 0, 15)
    const nativeToLocaleDateString = Date.prototype.toLocaleDateString

    cy.stub(Date.prototype, 'toLocaleDateString').callsFake(function (this: Date, locales, options) {
      return nativeToLocaleDateString.call(this, locales ?? 'en-US', options)
    })
    cy.then(() => i18n.changeLanguage('de'))
    cy.mount(
      (
        <svg viewBox="0 0 980 600">
          <Frame timestamps={[date, new Date(2025, 0, 16), new Date(2025, 0, 17)]} sunriseSunset={[]} />
        </svg>
      ) as ReactNode,
    )

    const expectedDate = new Intl.DateTimeFormat('de').format(date)
    cy.get('svg text').should(($labels) => {
      expect(Array.from($labels).some((label) => label.textContent?.includes(expectedDate))).to.equal(true)
    })
  })

  it('formats sunset times using the active language', () => {
    const date = new Date(2025, 0, 15)
    const sunset = new Date(2025, 0, 15, 16, 31)
    const nativeToLocaleTimeString = Date.prototype.toLocaleTimeString

    cy.stub(Date.prototype, 'toLocaleTimeString').callsFake(function (this: Date, locales, options) {
      return nativeToLocaleTimeString.call(this, locales ?? 'en-US', options)
    })
    cy.then(() => i18n.changeLanguage('de'))
    cy.mount(
      (
        <svg viewBox="0 0 980 600">
          <Frame
            timestamps={[date, new Date(2025, 0, 16), new Date(2025, 0, 17)]}
            sunriseSunset={[
              {
                date: formatLocalDate(date),
                sunrise: sunset.toISOString(),
                sunset: sunset.toISOString(),
              },
            ]}
          />
        </svg>
      ) as ReactNode,
    )

    cy.get('svg text').should(($labels) => {
      expect(Array.from($labels).some((label) => label.textContent?.includes('16:31'))).to.equal(true)
    })
  })

  it('renders the weather series and available precipitation data', () => {
    const weather = generateWeatherData(-3)
    cy.mount((<DesktopView weather={weather} sunriseSunset={[]} threshold={0.33} />) as ReactNode)

    cy.get('svg').within(() => {
      cy.get('polyline[id=temperature]').should('exist')
      cy.get('polyline[id=moisture]').should('exist')
      cy.get('[id^=rain-per-hour]').should('have.length', 24)
      cy.get('[id^=snowfall-per-hour]').should('have.length', 48)
    })

    cy.contains('Snowfall: 0.20 cm').should('be.visible')
  })

  it('marks reference hours and the selected hour', () => {
    const weather = generateWeatherData(-3)
    cy.mount((<DesktopView weather={weather} sunriseSunset={[]} threshold={0.33} />) as ReactNode)

    cy.findByRole('slider').then(($slider) => setSliderValue($slider[0] as HTMLInputElement, 0))

    cy.get('circle[data-marker-type=selected]').should('have.length', 2)
    cy.get('circle[data-marker-type=reference]').should(($markers) => {
      expect($markers).to.have.length(12)
      Array.from($markers).forEach((marker) => {
        expect([6, 12, 18]).to.include(new Date(marker.getAttribute('data-marker-time') ?? '').getHours())
      })
    })
  })

  it('shows sunset labels for the matching days', () => {
    const weather = generateWeatherData(-3)
    const sunriseSunset = generateSunriseSunsetData()
    const expectedSunsetTimes = sunriseSunset.map(({ sunset }) =>
      new Date(sunset).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' }),
    )
    cy.mount((<DesktopView weather={weather} sunriseSunset={sunriseSunset} threshold={0.33} />) as ReactNode)

    cy.findAllByText(/Sunset at.+/i).should(($sunsets) => {
      const renderedSunsets = Array.from($sunsets, (sunset) => sunset.textContent ?? '')
      expect(renderedSunsets).to.have.length(expectedSunsetTimes.length)
      expectedSunsetTimes.forEach((time) =>
        expect(renderedSunsets.some((label) => label.includes(time))).to.equal(true),
      )
    })
  })

  it('shows the selected time below the chart instead of repeating it in SVG tooltips', () => {
    cy.mount((<DesktopView weather={generateWeatherData(-3)} sunriseSunset={[]} threshold={0.33} />) as ReactNode)

    cy.findByRole('slider').then(($slider) => setSliderValue($slider[0] as HTMLInputElement, 10))

    cy.findByText('Selected time: 10:00').should('be.visible')
    cy.get('svg text').should(($texts) => {
      const standaloneTimes = Array.from($texts).filter((element) =>
        /^\d{1,2}:\d{2}(?::\d{2})?(?:\s?(?:AM|PM))?$/i.test(element.textContent?.trim() ?? ''),
      )
      expect(standaloneTimes).to.have.length(0)
    })
  })

  it('renders a taller desktop chart without making the card exceed the viewport', () => {
    cy.viewport(1920, 1080)
    cy.mount(
      <main className="dashboard-content">
        <section className="chart-card">
          <div className="chart-card-heading">
            <h3>Hour by Hour</h3>
          </div>
          <DesktopView weather={generateWeatherData(-3)} sunriseSunset={[]} threshold={0.33} />
        </section>
      </main>,
    )

    cy.get('.chart-card svg').should(($chart) => {
      expect($chart[0].getBoundingClientRect().height).to.be.greaterThan(740)
    })
    cy.get('.chart-card').should(($card) => {
      expect($card[0].getBoundingClientRect().bottom).to.be.at.most(window.innerHeight)
    })

    cy.viewport(1280, 768)
    cy.get('.chart-card').should(($card) => {
      expect($card[0].getBoundingClientRect().bottom).to.be.at.most(window.innerHeight)
    })
  })

  it('should render the provided threshold for cold weather', () => {
    cy.mount(
      (
        <DesktopView weather={generateWeatherData(0)} sunriseSunset={generateSunriseSunsetData()} threshold={0.5} />
      ) as ReactNode,
    )

    cy.get('svg').within(() => {
      cy.get('line[id=temperature-threshold]').should('have.attr', 'y1', 220).and('have.attr', 'y2', 220)

      cy.get('line[id=moisture-threshold]').and('have.attr', 'y1', 346.5).and('have.attr', 'y2', 346.5)
    })
  })

  it('should render the provided threshold for warm weather', () => {
    cy.mount(
      (
        <DesktopView weather={generateWeatherData()} sunriseSunset={generateSunriseSunsetData()} threshold={0.5} />
      ) as ReactNode,
    )

    cy.get('line[id=moisture-threshold]').should('have.attr', 'y1', 330).and('have.attr', 'y2', 330)
  })
})

function generateWeatherData(minTemp = 6): Array<WeatherDataResponseDto> {
  const start = new Date(2025, 0, 1)
  const soilTemperatures = [-3, -1, 0, 3, 6, 9, 12]

  return Array.from({ length: 48 }, (_, index) => {
    const timeSlot = new Date(start)
    timeSlot.setHours(start.getHours() + index)

    return {
      time: timeSlot.toISOString(),
      rain: index % 2 === 1 ? 0.5 : 0,
      snowfall: 0.2,
      soilMoisture0To1cm: 0.25 + (index % 5) * 0.02,
      soilMoisture1To3cm: 0,
      soilMoisture3To9cm: 0,
      soilMoisture9To27cm: 0,
      soilTemperature0cm: Math.max(minTemp, soilTemperatures[index % soilTemperatures.length]),
      soilTemperature6cm: 0,
      temperature2m: 0,
      windGusts10m: 30,
    }
  })
}

function generateSunriseSunsetData(): Array<SunriseSunsetResponseDto> {
  const firstDay = new Date(2025, 0, 1)
  const secondDay = new Date(2025, 0, 2)
  const atLocalTime = (date: Date, hour: number, minute = 0) => {
    const dateTime = new Date(date)
    dateTime.setHours(hour, minute, 0, 0)
    return dateTime.toISOString()
  }
  return [
    {
      date: formatLocalDate(firstDay),
      sunrise: atLocalTime(firstDay, 6),
      sunset: atLocalTime(firstDay, 18),
    },
    {
      date: formatLocalDate(secondDay),
      sunrise: atLocalTime(secondDay, 5, 50),
      sunset: atLocalTime(secondDay, 18, 10),
    },
  ]
}

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`
}

function setSliderValue(input: HTMLInputElement, value: number) {
  const appWindow = input.ownerDocument.defaultView
  const valueSetter = appWindow
    ? Object.getOwnPropertyDescriptor(appWindow.HTMLInputElement.prototype, 'value')?.set
    : undefined
  valueSetter?.call(input, value.toString())
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
