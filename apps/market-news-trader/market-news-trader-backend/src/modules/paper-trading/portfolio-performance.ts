export type PortfolioTrade = {
  symbol: string
  side: 'BUY' | 'SELL'
  quantity: number
  unitPrice: number
  tradedAt: Date
}

export type TradePerformance = {
  quantity: number
  averagePrice: number
  realizedGain: number
  realizedCostBasis: number
  investedAmount: number
}

export function calculateTradePerformance(trades: Array<PortfolioTrade>) {
  const performance = new Map<string, TradePerformance>()
  const chronologicalTrades = [...trades].sort((a, b) => a.tradedAt.getTime() - b.tradedAt.getTime())

  for (const trade of chronologicalTrades) {
    const current = performance.get(trade.symbol) ?? {
      quantity: 0,
      averagePrice: 0,
      realizedGain: 0,
      realizedCostBasis: 0,
      investedAmount: 0,
    }
    const quantity = Number(trade.quantity)
    const unitPrice = Number(trade.unitPrice)

    if (trade.side === 'BUY') {
      const nextQuantity = current.quantity + quantity
      current.averagePrice =
        nextQuantity > 0 ? (current.quantity * current.averagePrice + quantity * unitPrice) / nextQuantity : 0
      current.quantity = nextQuantity
      current.investedAmount += quantity * unitPrice
    } else {
      const soldQuantity = Math.min(quantity, current.quantity)
      current.realizedGain += soldQuantity * (unitPrice - current.averagePrice)
      current.realizedCostBasis += soldQuantity * current.averagePrice
      current.quantity = Math.max(0, current.quantity - soldQuantity)
      if (current.quantity === 0) {
        current.averagePrice = 0
      }
    }

    performance.set(trade.symbol, current)
  }

  return performance
}
