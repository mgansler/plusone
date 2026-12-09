import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Divider,
  Grid,
  Link,
  List,
  ListItem,
  ListItemText,
  Stack,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

import {
  useAddWatchlistItem,
  useAnalyzePendingArticles,
  useCreateSource,
  useGetArticles,
  useGetEventGroups,
  useGetMarketQuote,
  useGetPaperPortfolio,
  useGetPaperPortfolioHistory,
  useGetPaperTrades,
  useGetRecommendations,
  useGetSources,
  useGetWatchlist,
  useProcessPendingPaperTrades,
  useRecheckHistoricalSignals,
  useRemoveWatchlistItem,
  useRunIngestion,
  useUpdateSource,
} from '@plusone/market-news-trader-api-client'

const moneyFormatter = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD' })
const quantityFormatter = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 6 })

const signalActions = {
  BULLISH: { label: 'KAUFEN', palette: 'success' },
  BEARISH: { label: 'VERKAUFEN', palette: 'error' },
  NEUTRAL: { label: 'HALTEN', palette: 'grey' },
} as const

export function getSignalPresentation(sentiment: keyof typeof signalActions, confidence: number) {
  const normalizedConfidence = Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0

  return {
    ...signalActions[sentiment],
    opacity: 0.12 + normalizedConfidence * 0.38,
  }
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Die Anfrage ist fehlgeschlagen.'
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) {
    return '—'
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('de-DE')
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent>
        <Typography variant="h6" component="h2" gutterBottom>
          {title}
        </Typography>
        {children}
      </CardContent>
    </Card>
  )
}

type PerformancePoint = { capturedAt: string | Date; value: number; percentage?: number }

const percentageFormatter = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'always',
})

function PerformanceChart({
  title,
  points,
  includeZero = false,
}: {
  title: string
  points: Array<PerformancePoint>
  includeZero?: boolean
}) {
  const validPoints = points.filter(
    ({ value, capturedAt }) => Number.isFinite(value) && !Number.isNaN(new Date(capturedAt).getTime()),
  )
  if (validPoints.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Der Verlauf erscheint nach der ersten gespeicherten Bewertung.
      </Typography>
    )
  }

  const width = 640
  const height = 180
  const inset = 24
  const timestamps = validPoints.map(({ capturedAt }) => new Date(capturedAt).getTime())
  const values = validPoints.map(({ value }) => value)
  let minValue = Math.min(...values, ...(includeZero ? [0] : []))
  let maxValue = Math.max(...values, ...(includeZero ? [0] : []))
  if (minValue === maxValue) {
    const padding = Math.max(Math.abs(minValue) * 0.05, 1)
    minValue -= padding
    maxValue += padding
  }
  const minTimestamp = Math.min(...timestamps)
  const maxTimestamp = Math.max(...timestamps)
  const coordinates = validPoints.map(({ value, capturedAt }) => {
    const timestamp = new Date(capturedAt).getTime()
    const x =
      minTimestamp === maxTimestamp
        ? width / 2
        : inset + ((timestamp - minTimestamp) / (maxTimestamp - minTimestamp)) * (width - inset * 2)
    const y = height - inset - ((value - minValue) / (maxValue - minValue)) * (height - inset * 2)
    return `${x},${y}`
  })
  const lastValue = values[values.length - 1]
  const firstValue = values[0]
  const lineColor = lastValue >= (includeZero ? 0 : firstValue) ? '#2e7d32' : '#d32f2f'
  const zeroY = height - inset - ((0 - minValue) / (maxValue - minValue)) * (height - inset * 2)
  const lastCoordinate = coordinates[coordinates.length - 1].split(',').map(Number)

  return (
    <Box>
      <svg role="img" aria-label={`${title}: zeitlicher Verlauf`} viewBox={`0 0 ${width} ${height}`} width="100%">
        {includeZero && zeroY >= inset && zeroY <= height - inset && (
          <line x1={inset} x2={width - inset} y1={zeroY} y2={zeroY} stroke="#9e9e9e" strokeDasharray="4 4" />
        )}
        <polyline
          fill="none"
          stroke={lineColor}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={coordinates.join(' ')}
        />
        <circle cx={lastCoordinate[0]} cy={lastCoordinate[1]} r="5" fill={lineColor} />
      </svg>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="caption" color="text.secondary">
          {formatDate(validPoints[0].capturedAt)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {formatPerformancePoint(validPoints[0])} → {formatPerformancePoint(validPoints[validPoints.length - 1])}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {formatDate(validPoints[validPoints.length - 1].capturedAt)}
        </Typography>
      </Box>
    </Box>
  )
}

function formatPerformancePoint(point: PerformancePoint) {
  const percentage = point.percentage === undefined ? '' : ` (${percentageFormatter.format(point.percentage)}%)`
  return `${moneyFormatter.format(point.value)}${percentage}`
}

function GainLoss({ label, value, percentage }: { label: string; value: number | null; percentage: number | null }) {
  return (
    <Typography variant="body2" color={value === null ? 'text.secondary' : value >= 0 ? 'success.main' : 'error.main'}>
      {label}:{' '}
      {value === null
        ? 'nicht verfügbar'
        : `${moneyFormatter.format(value)}${percentage === null ? '' : ` (${percentageFormatter.format(percentage)}%)`}`}
    </Typography>
  )
}

function WatchlistEntry({
  symbol,
  companyName,
  enabled,
  onRemove,
}: {
  symbol: string
  companyName: string | null
  enabled: boolean
  onRemove: () => void
}) {
  const quoteQuery = useGetMarketQuote(symbol, {
    query: { enabled, refetchInterval: 300_000, staleTime: 240_000, retry: false },
  })
  const quoteStatus = !enabled
    ? 'Kursabruf deaktiviert'
    : quoteQuery.isLoading
      ? 'Lade Kurs …'
      : quoteQuery.error
        ? `Kurs nicht verfügbar: ${errorText(quoteQuery.error)}`
        : quoteQuery.data
          ? `${moneyFormatter.format(quoteQuery.data.price)} · Stand ${formatDate(quoteQuery.data.observedAt)}`
          : 'Noch kein Kurs geladen'

  return (
    <ListItem
      divider
      secondaryAction={
        <Button size="small" color="error" onClick={onRemove}>
          Entfernen
        </Button>
      }
    >
      <ListItemText primary={companyName ? `${companyName} (${symbol})` : symbol} secondary={quoteStatus} />
    </ListItem>
  )
}

export function App() {
  const queryClient = useQueryClient()
  const [sourceName, setSourceName] = useState('')
  const [feedUrl, setFeedUrl] = useState('')
  const [symbol, setSymbol] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [historicalRecheckMessage, setHistoricalRecheckMessage] = useState('')

  const sourcesQuery = useGetSources({ query: { refetchInterval: 60_000 } })
  const watchlistQuery = useGetWatchlist({ query: { refetchInterval: 60_000 } })
  const articlesQuery = useGetArticles({ limit: '50' }, { query: { refetchInterval: 60_000 } })
  const recommendationsQuery = useGetRecommendations({ query: { refetchInterval: 30_000 } })
  const eventGroupsQuery = useGetEventGroups({ query: { refetchInterval: 30_000 } })
  const portfolioQuery = useGetPaperPortfolio({ query: { refetchInterval: 30_000 } })
  const portfolioHistoryQuery = useGetPaperPortfolioHistory({ query: { refetchInterval: 30_000 } })
  const tradesQuery = useGetPaperTrades({ query: { refetchInterval: 30_000 } })

  const refreshDashboard = () => queryClient.invalidateQueries()
  const createSource = useCreateSource({
    mutation: {
      onSuccess: async () => {
        await refreshDashboard()
        setSourceName('')
        setFeedUrl('')
      },
    },
  })
  const addWatchlistItem = useAddWatchlistItem({
    mutation: {
      onSuccess: async () => {
        await refreshDashboard()
        setSymbol('')
        setCompanyName('')
      },
    },
  })
  const addRecommendedWatchlistItem = useAddWatchlistItem({
    mutation: { onSuccess: refreshDashboard },
  })
  const updateSource = useUpdateSource({ mutation: { onSuccess: refreshDashboard } })
  const removeWatchlistItem = useRemoveWatchlistItem({ mutation: { onSuccess: refreshDashboard } })
  const runIngestion = useRunIngestion({ mutation: { onSuccess: refreshDashboard } })
  const analyzePending = useAnalyzePendingArticles({ mutation: { onSuccess: refreshDashboard } })
  const processPendingTrades = useProcessPendingPaperTrades({ mutation: { onSuccess: refreshDashboard } })
  const recheckHistoricalSignals = useRecheckHistoricalSignals({
    mutation: {
      onMutate: () => setHistoricalRecheckMessage(''),
      onSuccess: async (result) => {
        await refreshDashboard()
        setHistoricalRecheckMessage(
          `Rückprüfung abgeschlossen: ${result.analysesChecked} Analysen und ${result.signalsChecked} Signale geprüft; ${result.eligibleSignals} waren qualifiziert.${result.failedAnalyses ? ` ${result.failedAnalyses} Analyse(n) konnten nicht verarbeitet werden.` : ''}`,
        )
      },
    },
  })

  const actionErrors = [
    createSource.error,
    addWatchlistItem.error,
    addRecommendedWatchlistItem.error,
    updateSource.error,
    removeWatchlistItem.error,
    runIngestion.error,
    analyzePending.error,
    processPendingTrades.error,
    recheckHistoricalSignals.error,
  ].filter(Boolean)

  function submitSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    createSource.mutate({ data: { name: sourceName, feedUrl } })
  }

  function submitWatchlistItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    addWatchlistItem.mutate({ data: { symbol, companyName: companyName || undefined } })
  }

  return (
    <>
      <AppBar position="sticky">
        <Toolbar>
          <Typography variant="h6" component="h1" sx={{ flexGrow: 1 }}>
            Market News Trader
          </Typography>
          <Chip color="warning" label="Paper-Trading · keine echten Orders" />
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Stack spacing={2}>
          <Alert severity="info">
            Lokale News-Analyse und virtuelle Simulation. Empfehlungen sind keine Anlageberatung; Modell- und Kursdaten
            können unvollständig oder verspätet sein.
          </Alert>

          {actionErrors.map((error, index) => (
            <Alert key={index} severity="error">
              {errorText(error)}
            </Alert>
          ))}
          {historicalRecheckMessage && <Alert severity="success">{historicalRecheckMessage}</Alert>}

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button variant="contained" onClick={() => runIngestion.mutate()} disabled={runIngestion.isPending}>
              News jetzt abrufen
            </Button>
            <Button variant="outlined" onClick={() => analyzePending.mutate()} disabled={analyzePending.isPending}>
              Analyse erneut starten
            </Button>
            <Button
              variant="outlined"
              onClick={() => processPendingTrades.mutate()}
              disabled={processPendingTrades.isPending}
            >
              Paper-Trades erneut prüfen
            </Button>
            <Button
              variant="outlined"
              onClick={() => recheckHistoricalSignals.mutate()}
              disabled={recheckHistoricalSignals.isPending}
            >
              Ältere Signale prüfen
            </Button>
          </Stack>

          <SectionCard title="Portfolio-Zeitverlauf">
            {portfolioHistoryQuery.isLoading ? (
              <CircularProgress size={24} />
            ) : portfolioHistoryQuery.error ? (
              <Alert severity="error">{errorText(portfolioHistoryQuery.error)}</Alert>
            ) : (
              <PerformanceChart
                title="Gesamtportfolio – Rendite bezogen auf investiertes Kapital"
                points={(portfolioHistoryQuery.data?.snapshots ?? []).map((snapshot) => ({
                  capturedAt: snapshot.capturedAt,
                  value: snapshot.totalValue,
                  percentage: snapshot.profitLossPercent,
                }))}
              />
            )}
          </SectionCard>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <SectionCard title="Paper-Portfolio">
                {portfolioQuery.isLoading ? (
                  <CircularProgress size={24} />
                ) : portfolioQuery.error ? (
                  <Alert severity="error">{errorText(portfolioQuery.error)}</Alert>
                ) : portfolioQuery.data ? (
                  <Stack spacing={1}>
                    <Typography>Gesamtwert: {moneyFormatter.format(portfolioQuery.data.totalValue)}</Typography>
                    <GainLoss
                      label="Gewinn/Verlust seit Start (auf investiertes Kapital)"
                      value={portfolioQuery.data.profitLoss}
                      percentage={portfolioQuery.data.profitLossPercent}
                    />
                    <Typography>Cash: {moneyFormatter.format(portfolioQuery.data.cash)}</Typography>
                    <Typography>Startkapital: {moneyFormatter.format(portfolioQuery.data.initialBalance)}</Typography>
                    {!portfolioQuery.data.hasCurrentQuotes && portfolioQuery.data.positions.length > 0 && (
                      <Alert severity="warning">
                        Mindestens ein Wert nutzt den Einstandskurs statt eines aktuellen Kurses.
                      </Alert>
                    )}
                    <Divider />
                    {portfolioQuery.data.positions.length === 0 ? (
                      <Typography color="text.secondary">Noch keine simulierten Positionen.</Typography>
                    ) : (
                      portfolioQuery.data.positions.map((position) => (
                        <Box key={position.symbol}>
                          <Typography sx={{ fontWeight: 600 }}>{position.symbol}</Typography>
                          {position.quantity > 0 ? (
                            <>
                              <Typography variant="body2">
                                {quantityFormatter.format(position.quantity)} Stück · Einstand{' '}
                                {moneyFormatter.format(position.averagePrice)}
                              </Typography>
                              <Typography variant="body2">
                                Wert {moneyFormatter.format(position.marketValue)} · Kurs{' '}
                                {position.currentPrice === null
                                  ? 'nicht verfügbar'
                                  : moneyFormatter.format(position.currentPrice)}
                              </Typography>
                            </>
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              Position geschlossen
                            </Typography>
                          )}
                          <GainLoss
                            label="Realisiert seit Kauf"
                            value={position.realizedGain}
                            percentage={position.realizedGainPercent}
                          />
                          <GainLoss
                            label="Offener Gewinn/Verlust"
                            value={position.unrealizedGain}
                            percentage={position.unrealizedGainPercent}
                          />
                          <GainLoss
                            label="Gesamt seit Kauf"
                            value={position.totalGain}
                            percentage={position.totalGainPercent}
                          />
                          <PerformanceChart
                            title={`${position.symbol} Gewinn/Verlust`}
                            includeZero
                            points={(portfolioHistoryQuery.data?.snapshots ?? []).flatMap((snapshot) => {
                              const positionSnapshot = snapshot.positions.find(
                                ({ symbol: itemSymbol }) => itemSymbol === position.symbol,
                              )
                              return positionSnapshot
                                ? [
                                    {
                                      capturedAt: snapshot.capturedAt,
                                      value: positionSnapshot.profitLoss,
                                      percentage: positionSnapshot.profitLossPercent,
                                    },
                                  ]
                                : []
                            })}
                          />
                          <Typography variant="caption" color="text.secondary">
                            Kurszeit: {formatDate(position.quoteObservedAt)}
                          </Typography>
                        </Box>
                      ))
                    )}
                  </Stack>
                ) : null}
              </SectionCard>
            </Grid>

            <Grid size={{ xs: 12, md: 8 }}>
              <SectionCard title="Empfehlungen">
                {eventGroupsQuery.isLoading ? (
                  <CircularProgress size={24} />
                ) : eventGroupsQuery.error ? (
                  <Alert severity="error">Ereignisabgleich nicht verfügbar: {errorText(eventGroupsQuery.error)}</Alert>
                ) : (
                  <Stack spacing={1}>
                    <Typography variant="subtitle2">Signal-Abgleich</Typography>
                    {eventGroupsQuery.data?.length ? (
                      eventGroupsQuery.data.map((group) => (
                        <Alert key={group.id} severity={group.status === 'CONFLICTED' ? 'error' : 'info'}>
                          <Stack spacing={0.5}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                              {group.symbol} · {group.event}
                            </Typography>
                            <Typography variant="body2">
                              {group.status === 'CONFLICTED'
                                ? 'Widersprüchliche Signale – automatischer Handel für dieses Ereignis gesperrt.'
                                : `Wartet auf eine zweite unabhängige Quelle (${group.sourceCount} bisher); Einzelmeldung wird nach ${formatDate(group.expiresAt)} verarbeitet.`}
                            </Typography>
                            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                              {group.sources.map((source) => (
                                <Link
                                  key={`${group.id}-${source.url}`}
                                  href={source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  underline="hover"
                                  variant="caption"
                                >
                                  {source.sourceName}: {source.title}
                                </Link>
                              ))}
                            </Stack>
                          </Stack>
                        </Alert>
                      ))
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        Keine Ereignisse warten auf Bestätigung oder sind wegen widersprüchlicher Quellen gesperrt.
                      </Typography>
                    )}
                  </Stack>
                )}
                <Divider sx={{ my: 2 }} />
                {recommendationsQuery.isLoading ? (
                  <CircularProgress size={24} />
                ) : recommendationsQuery.error ? (
                  <Alert severity="error">{errorText(recommendationsQuery.error)}</Alert>
                ) : recommendationsQuery.data?.length ? (
                  <List disablePadding>
                    {recommendationsQuery.data.map((recommendation) => (
                      <ListItem key={recommendation.id} divider alignItems="flex-start" disableGutters>
                        <ListItemText
                          primary={
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <Typography sx={{ fontWeight: 700 }}>
                                {recommendation.companyName
                                  ? `${recommendation.companyName} (${recommendation.symbol})`
                                  : recommendation.symbol}
                              </Typography>
                              <Chip
                                size="small"
                                color={recommendation.action === 'BUY' ? 'success' : 'error'}
                                label={recommendation.action}
                              />
                              <Typography variant="body2">
                                Konfidenz {(recommendation.confidence * 100).toFixed(0)}%
                              </Typography>
                            </Stack>
                          }
                          secondary={
                            <>
                              <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                                {recommendation.reason}
                              </Typography>
                              <Link
                                href={recommendation.articleUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                underline="hover"
                              >
                                {recommendation.articleTitle}
                              </Link>
                              <Typography component="span" variant="caption" sx={{ display: 'block' }}>
                                Ereignisabgleich: {recommendation.sourceCount} unabhängige Quelle(n)
                                {recommendation.event ? ` · ${recommendation.event}` : ''}
                              </Typography>
                              <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
                                {recommendation.sources
                                  .filter((source) => source.url !== recommendation.articleUrl)
                                  .map((source) => (
                                    <Link
                                      key={`${recommendation.id}-${source.url}`}
                                      href={source.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      underline="hover"
                                      variant="caption"
                                    >
                                      {source.sourceName}: {source.title}
                                    </Link>
                                  ))}
                              </Box>
                              <Typography component="span" variant="caption" sx={{ display: 'block' }}>
                                {recommendation.paperTrade
                                  ? `Simuliert: ${quantityFormatter.format(recommendation.paperTrade.quantity)} Stück zu ${moneyFormatter.format(recommendation.paperTrade.unitPrice)}`
                                  : 'Noch kein Paper-Trade (z. B. kein Kurs oder keine passende Position).'}
                              </Typography>
                              {recommendation.action === 'BUY' &&
                                watchlistQuery.data?.every(
                                  (item) => item.symbol.toUpperCase() !== recommendation.symbol.toUpperCase(),
                                ) && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    sx={{ mt: 1 }}
                                    disabled={addRecommendedWatchlistItem.isPending}
                                    onClick={() =>
                                      addRecommendedWatchlistItem.mutate({
                                        data: {
                                          symbol: recommendation.symbol,
                                          companyName: recommendation.companyName ?? undefined,
                                        },
                                      })
                                    }
                                  >
                                    Zur Watchlist hinzufügen
                                  </Button>
                                )}
                            </>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                ) : (
                  <Typography color="text.secondary">Noch keine regelbasierten Empfehlungen.</Typography>
                )}
              </SectionCard>
            </Grid>

            <Grid size={{ xs: 12, md: 7 }}>
              <SectionCard title="Aktuelle News">
                {articlesQuery.isLoading ? (
                  <CircularProgress size={24} />
                ) : articlesQuery.error ? (
                  <Alert severity="error">{errorText(articlesQuery.error)}</Alert>
                ) : articlesQuery.data?.length ? (
                  <List disablePadding>
                    {articlesQuery.data.map((article) => (
                      <ListItem key={article.id} divider alignItems="flex-start" disableGutters>
                        <ListItemText
                          primary={
                            <Link
                              href={article.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              underline="hover"
                              color="inherit"
                            >
                              {article.title}
                            </Link>
                          }
                          secondary={
                            <>
                              <Typography component="span" variant="caption" sx={{ display: 'block' }}>
                                {article.sourceName} · {formatDate(article.publishedAt)}
                              </Typography>
                              {article.analysis ? (
                                <>
                                  <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                                    {article.analysis.summary ?? article.analysis.event ?? 'Analyse abgeschlossen.'}
                                  </Typography>
                                  {article.analysis.status === 'FAILED' && (
                                    <Typography
                                      component="span"
                                      color="error"
                                      variant="body2"
                                      sx={{ display: 'block' }}
                                    >
                                      Analysefehler: {article.analysis.error}
                                    </Typography>
                                  )}
                                  <Stack direction="row" spacing={0.5} useFlexGap sx={{ mt: 0.5, flexWrap: 'wrap' }}>
                                    {article.analysis.signals.map((signal) => {
                                      const presentation = getSignalPresentation(signal.sentiment, signal.confidence)

                                      return (
                                        <Chip
                                          key={`${article.id}-${signal.symbol}`}
                                          size="small"
                                          variant="outlined"
                                          sx={(theme) => {
                                            const signalColor =
                                              presentation.palette === 'success'
                                                ? theme.palette.success.main
                                                : presentation.palette === 'error'
                                                  ? theme.palette.error.main
                                                  : theme.palette.grey[600]

                                            return {
                                              color:
                                                presentation.palette === 'success'
                                                  ? theme.palette.success.dark
                                                  : presentation.palette === 'error'
                                                    ? theme.palette.error.dark
                                                    : theme.palette.text.primary,
                                              backgroundColor: alpha(signalColor, presentation.opacity),
                                              borderColor: alpha(
                                                signalColor,
                                                Math.min(0.85, presentation.opacity + 0.25),
                                              ),
                                            }
                                          }}
                                          label={`${signal.companyName ? `${signal.companyName} (${signal.symbol})` : signal.symbol} · ${presentation.label} · ${(signal.confidence * 100).toFixed(0)}%`}
                                        />
                                      )
                                    })}
                                  </Stack>
                                </>
                              ) : (
                                <Typography
                                  component="span"
                                  variant="body2"
                                  sx={{ display: 'block' }}
                                  color="text.secondary"
                                >
                                  Analyse steht noch aus.
                                </Typography>
                              )}
                            </>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                ) : (
                  <Typography color="text.secondary">
                    Noch keine Artikel. Füge eine RSS-Quelle hinzu und starte den Abruf.
                  </Typography>
                )}
              </SectionCard>
            </Grid>

            <Grid size={{ xs: 12, md: 5 }}>
              <Stack spacing={2}>
                <SectionCard title="RSS-Quellen">
                  <Box
                    component="form"
                    onSubmit={submitSource}
                    sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}
                  >
                    <TextField
                      size="small"
                      label="Name"
                      value={sourceName}
                      onChange={(event) => setSourceName(event.target.value)}
                      required
                    />
                    <TextField
                      size="small"
                      label="RSS-URL"
                      type="url"
                      value={feedUrl}
                      onChange={(event) => setFeedUrl(event.target.value)}
                      required
                      sx={{ flexGrow: 1, minWidth: 220 }}
                    />
                    <Button type="submit" variant="contained" disabled={createSource.isPending}>
                      Hinzufügen
                    </Button>
                  </Box>
                  {sourcesQuery.isLoading ? (
                    <CircularProgress size={24} />
                  ) : sourcesQuery.error ? (
                    <Alert severity="error">{errorText(sourcesQuery.error)}</Alert>
                  ) : sourcesQuery.data?.length ? (
                    <List dense disablePadding>
                      {sourcesQuery.data.map((source) => (
                        <ListItem
                          key={source.id}
                          divider
                          secondaryAction={
                            <Button
                              size="small"
                              onClick={() => updateSource.mutate({ id: source.id, data: { enabled: !source.enabled } })}
                            >
                              {source.enabled ? 'Deaktivieren' : 'Aktivieren'}
                            </Button>
                          }
                        >
                          <ListItemText
                            primary={source.name}
                            secondary={`${source.feedUrl} · zuletzt: ${formatDate(source.lastFetchedAt)}`}
                          />
                        </ListItem>
                      ))}
                    </List>
                  ) : (
                    <Typography color="text.secondary">Noch keine Quellen eingerichtet.</Typography>
                  )}
                </SectionCard>

                <SectionCard title="Watchlist">
                  <Box
                    component="form"
                    onSubmit={submitWatchlistItem}
                    sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}
                  >
                    <TextField
                      size="small"
                      label="Ticker"
                      value={symbol}
                      onChange={(event) => setSymbol(event.target.value.toUpperCase())}
                      slotProps={{ htmlInput: { maxLength: 10, pattern: '[A-Za-z][A-Za-z0-9.-]{0,9}' } }}
                      required
                    />
                    <TextField
                      size="small"
                      label="Unternehmen (optional)"
                      value={companyName}
                      onChange={(event) => setCompanyName(event.target.value)}
                      sx={{ flexGrow: 1, minWidth: 180 }}
                    />
                    <Button type="submit" variant="contained" disabled={addWatchlistItem.isPending}>
                      Hinzufügen
                    </Button>
                  </Box>
                  {watchlistQuery.isLoading ? (
                    <CircularProgress size={24} />
                  ) : watchlistQuery.error ? (
                    <Alert severity="error">{errorText(watchlistQuery.error)}</Alert>
                  ) : watchlistQuery.data?.length ? (
                    <List dense disablePadding>
                      {watchlistQuery.data.map((item) => (
                        <WatchlistEntry
                          key={item.id}
                          symbol={item.symbol}
                          companyName={item.companyName}
                          enabled={item.enabled}
                          onRemove={() => removeWatchlistItem.mutate({ id: item.id })}
                        />
                      ))}
                    </List>
                  ) : (
                    <Typography color="text.secondary">Füge Ticker hinzu, die analysiert werden sollen.</Typography>
                  )}
                </SectionCard>

                <SectionCard title="Letzte simulierte Trades">
                  {tradesQuery.isLoading ? (
                    <CircularProgress size={24} />
                  ) : tradesQuery.error ? (
                    <Alert severity="error">{errorText(tradesQuery.error)}</Alert>
                  ) : tradesQuery.data?.length ? (
                    <List dense disablePadding>
                      {tradesQuery.data.slice(0, 10).map((trade) => (
                        <ListItem key={trade.id} divider disableGutters>
                          <ListItemText
                            primary={`${trade.side} ${trade.symbol} · ${quantityFormatter.format(trade.quantity)} Stück`}
                            secondary={`${moneyFormatter.format(trade.total)} · ${formatDate(trade.tradedAt)}`}
                          />
                        </ListItem>
                      ))}
                    </List>
                  ) : (
                    <Typography color="text.secondary">Noch keine Trades simuliert.</Typography>
                  )}
                </SectionCard>
              </Stack>
            </Grid>
          </Grid>
        </Stack>
      </Container>
    </>
  )
}
