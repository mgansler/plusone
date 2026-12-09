import { calculateTradePerformance } from './portfolio-performance'

describe('calculateTradePerformance', () => {
  it('calculates realized gain using the average cost of multiple purchases', () => {
    const performance = calculateTradePerformance([
      { symbol: 'AAPL', side: 'BUY', quantity: 10, unitPrice: 100, tradedAt: new Date('2026-01-01') },
      { symbol: 'AAPL', side: 'BUY', quantity: 10, unitPrice: 120, tradedAt: new Date('2026-01-02') },
      { symbol: 'AAPL', side: 'SELL', quantity: 5, unitPrice: 110, tradedAt: new Date('2026-01-03') },
      { symbol: 'AAPL', side: 'SELL', quantity: 15, unitPrice: 90, tradedAt: new Date('2026-01-04') },
    ])

    expect(performance.get('AAPL')).toEqual({
      quantity: 0,
      averagePrice: 0,
      realizedGain: -300,
      realizedCostBasis: 2_200,
      investedAmount: 2_200,
    })
  })

  it('keeps realized gains separate for each symbol', () => {
    const performance = calculateTradePerformance([
      { symbol: 'AAPL', side: 'BUY', quantity: 2, unitPrice: 100, tradedAt: new Date('2026-01-01') },
      { symbol: 'MSFT', side: 'BUY', quantity: 1, unitPrice: 200, tradedAt: new Date('2026-01-01') },
      { symbol: 'AAPL', side: 'SELL', quantity: 2, unitPrice: 125, tradedAt: new Date('2026-01-02') },
    ])

    expect(performance.get('AAPL')?.realizedGain).toBe(50)
    expect(performance.get('MSFT')).toEqual({
      quantity: 1,
      averagePrice: 200,
      realizedGain: 0,
      realizedCostBasis: 0,
      investedAmount: 200,
    })
  })
})
