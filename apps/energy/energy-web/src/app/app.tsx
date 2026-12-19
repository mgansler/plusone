import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'

import {
  archiveMeter,
  createGasBillingPeriod,
  createMeter,
  createMeterReading,
  listEnergySyncConflicts,
  listGasBillingPeriods,
  listMeterReadings,
  listMeters,
  type EnergySyncConflictRecord,
  type EnergyType,
  type GasBillingPeriod,
  type Meter,
  type MeterReading,
  type MeterReadingOrderBounds,
  updateMeterReading,
} from '@plusone/energy-local-store'
import { getEnergyAuthStatusFromOpenApi } from '@plusone/energy-api-client'
import type { EnergyAuthStatusDto } from '@plusone/energy-api-client'

import { AuthPanel } from './auth-panel'
import { getSyncErrorMessage, resolveEnergySyncConflict, synchronizeEnergyData } from './energy-sync'
import {
  formatDate,
  formatNumber,
  getLocalDate,
  getMeterConsumption,
  isMonthlyReadingReminderDue,
} from './energy-format'

type ActiveTab = 'overview' | 'meters' | 'history'

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview')
  const [meters, setMeters] = useState<Array<Meter>>([])
  const [readings, setReadings] = useState<Array<MeterReading>>([])
  const [billingPeriods, setBillingPeriods] = useState<Array<GasBillingPeriod>>([])
  const [syncConflicts, setSyncConflicts] = useState<Array<EnergySyncConflictRecord>>([])
  const [syncStatus, setSyncStatus] = useState<'syncing' | 'synced' | 'offline' | 'locked' | 'error' | 'conflict'>(
    'syncing',
  )
  const [syncMessage, setSyncMessage] = useState('')
  const [authStatus, setAuthStatus] = useState<EnergyAuthStatusDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [showMeterForm, setShowMeterForm] = useState(false)
  const [showReadingForm, setShowReadingForm] = useState(false)
  const [readingToEdit, setReadingToEdit] = useState<MeterReading | null>(null)
  const [showBillingForm, setShowBillingForm] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const isSyncing = useRef(false)
  const syncAgain = useRef(false)

  const refreshAuthStatus = useCallback(async () => {
    try {
      setAuthStatus(await getEnergyAuthStatusFromOpenApi())
    } catch {
      setAuthStatus(null)
    }
  }, [])

  const refresh = useCallback(async () => {
    const [nextMeters, nextReadings, nextBillingPeriods, nextConflicts] = await Promise.all([
      listMeters(),
      listMeterReadings(),
      listGasBillingPeriods(),
      listEnergySyncConflicts(),
    ])
    setMeters(nextMeters)
    setReadings(nextReadings)
    setBillingPeriods(nextBillingPeriods)
    setSyncConflicts(nextConflicts)
    setLoading(false)
  }, [])

  const synchronize = useCallback(async () => {
    if (isSyncing.current) {
      syncAgain.current = true
      return
    }
    isSyncing.current = true
    try {
      do {
        syncAgain.current = false
        setSyncStatus('syncing')
        setSyncMessage('')
        try {
          await synchronizeEnergyData()
          await refresh()
          const conflicts = await listEnergySyncConflicts()
          setSyncStatus(conflicts.length ? 'conflict' : 'synced')
        } catch (caught) {
          await refresh()
          setSyncStatus(
            caught instanceof Error && 'status' in caught && caught.status === 401
              ? 'locked'
              : caught instanceof Error && 'status' in caught && caught.status === 409
                ? 'conflict'
                : navigator.onLine
                  ? 'error'
                  : 'offline',
          )
          setSyncMessage(getSyncErrorMessage(caught))
        }
      } while (syncAgain.current)
    } finally {
      isSyncing.current = false
    }
  }, [refresh])

  const handleAuthChanged = useCallback(async () => {
    await refreshAuthStatus()
    await synchronize()
  }, [refreshAuthStatus, synchronize])

  useEffect(() => {
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshAuthStatus()
        void synchronize()
      }
    }
    void refreshAuthStatus()
    void synchronize()
    window.addEventListener('online', syncWhenVisible)
    document.addEventListener('visibilitychange', syncWhenVisible)
    return () => {
      window.removeEventListener('online', syncWhenVisible)
      document.removeEventListener('visibilitychange', syncWhenVisible)
    }
  }, [refreshAuthStatus, synchronize])

  const activeMeters = useMemo(() => meters.filter((meter) => !meter.archivedAt), [meters])
  const reminderDue = isMonthlyReadingReminderDue(activeMeters, readings)
  const latestReading = readings[0]
  const latestMeter = latestReading ? meters.find((meter) => meter.id === latestReading.meterId) : undefined
  const today = getLocalDate()
  const readingOrderConflictForEdit = readingToEdit
    ? syncConflicts.find((conflict) => conflict.reason === 'reading-order' && conflict.recordId === readingToEdit.id)
    : undefined

  async function submitMeter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const energyType = formData.get('energyType') === 'gas' ? 'gas' : 'electricity'

    setError('')
    try {
      await createMeter({
        label: String(formData.get('label') ?? ''),
        energyType,
        unit: energyType === 'gas' ? 'm³' : 'kWh',
      })
      await refresh()
      void synchronize()
      form.reset()
      setShowMeterForm(false)
      setMessage(`${energyType === 'gas' ? 'Gas' : 'Strom'}zähler hinzugefügt.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Der Zähler konnte nicht gespeichert werden.')
    }
  }

  async function submitReading(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)

    setError('')
    try {
      const input = {
        meterId: String(formData.get('meterId') ?? readingToEdit?.meterId ?? ''),
        readingDate: String(formData.get('readingDate') ?? readingToEdit?.readingDate ?? ''),
        readingValue: Number(formData.get('readingValue')),
        note: String(formData.get('note') ?? ''),
      }
      if (readingToEdit) {
        await updateMeterReading(readingToEdit.id, input, readingOrderConflictForEdit?.readingOrder)
        await resolveEnergySyncConflict(`reading:${readingToEdit.id}`, 'local')
        setReadingToEdit(null)
        setMessage('Zählerstand korrigiert und wird synchronisiert.')
      } else {
        await createMeterReading(input)
        setMessage('Zählerstand lokal gespeichert und für die Synchronisierung vorgemerkt.')
      }
      await refresh()
      form.reset()
      setShowReadingForm(false)
      void synchronize()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Der Zählerstand konnte nicht gespeichert werden.')
    }
  }

  async function submitBillingPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)

    setError('')
    try {
      await createGasBillingPeriod({
        periodStart: String(formData.get('periodStart') ?? ''),
        periodEnd: String(formData.get('periodEnd') ?? ''),
        consumptionKwh: Number(formData.get('consumptionKwh')),
        note: String(formData.get('note') ?? ''),
      })
      await refresh()
      void synchronize()
      form.reset()
      setShowBillingForm(false)
      setMessage('Abrechnungswert gespeichert.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Der Abrechnungswert konnte nicht gespeichert werden.')
    }
  }

  async function handleArchive(meter: Meter) {
    if (!window.confirm(`${meter.label} archivieren? Die bisherigen Stände bleiben erhalten.`)) {
      return
    }
    await archiveMeter(meter.id)
    await refresh()
    void synchronize()
    setMessage(`${meter.label} wurde archiviert.`)
  }

  async function handleConflictResolution(
    conflict: EnergySyncConflictRecord,
    resolution: 'server' | 'local' | 'discard',
  ) {
    setError('')
    if (resolution === 'discard' && !window.confirm('Den nicht synchronisierten Zählerstand wirklich verwerfen?')) {
      return
    }
    try {
      await resolveEnergySyncConflict(conflict.id, resolution)
      await synchronize()
      setMessage(
        resolution === 'server'
          ? 'Die Serverversion wurde übernommen.'
          : resolution === 'discard'
            ? 'Der lokale Zählerstand wurde verworfen.'
            : 'Die lokale Version wird erneut synchronisiert.',
      )
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Der Konflikt konnte nicht aufgelöst werden.')
    }
  }

  function handleReadingOrderEdit(conflict: EnergySyncConflictRecord) {
    if (conflict.reason !== 'reading-order' || !isMeterReadingRecord(conflict.localRecord)) {
      return
    }
    setActiveTab('history')
    setShowReadingForm(false)
    setReadingToEdit(conflict.localRecord)
    setError('')
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">ENERGIE · PRIVAT</p>
          <h1>Dein Verbrauch.</h1>
        </div>
        <button
          className="device-status"
          type="button"
          onClick={() => void synchronize()}
          aria-label="Synchronisierung erneut versuchen"
          disabled={syncStatus === 'syncing'}
        >
          <span className="status-dot" data-status={syncStatus} />
          <span>
            {
              {
                syncing: 'Synchronisiere …',
                synced: 'Synchronisiert',
                offline: 'Offline',
                locked: 'Nur lokal',
                error: 'Sync-Fehler',
                conflict: 'Konflikt',
              }[syncStatus]
            }
          </span>
        </button>
      </header>

      {syncMessage && (
        <p className="sync-message" role="status">
          {syncMessage}
        </p>
      )}
      {authStatus && <AuthPanel status={authStatus} onAuthChanged={handleAuthChanged} />}
      {message && (
        <p className="feedback success" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="feedback error" role="alert">
          {error}
        </p>
      )}
      {syncConflicts.length > 0 && (
        <section className="sync-conflicts" aria-labelledby="sync-conflicts-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow muted">ABGLEICH</p>
              <h2 id="sync-conflicts-title">Änderungen vergleichen</h2>
            </div>
          </div>
          {syncConflicts.map((conflict) => (
            <article className="sync-conflict-card" key={conflict.id}>
              {conflict.reason === 'reading-order' ? (
                <>
                  <p>{describeConflict(conflict)}</p>
                  {conflict.readingOrder && (
                    <p className="conflict-reading-bounds">{describeReadingOrderBounds(conflict.readingOrder)}</p>
                  )}
                  <div className="conflict-actions">
                    <button
                      type="button"
                      className="button button-dark"
                      onClick={() => handleReadingOrderEdit(conflict)}
                    >
                      Messwert korrigieren
                    </button>
                    <button
                      type="button"
                      className="button button-light"
                      onClick={() => void handleConflictResolution(conflict, 'discard')}
                    >
                      Messwert verwerfen
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>{describeConflict(conflict)}</p>
                  <div className="conflict-actions">
                    {conflict.serverRecord && (
                      <button
                        type="button"
                        className="button button-light"
                        onClick={() => void handleConflictResolution(conflict, 'server')}
                      >
                        Serverversion übernehmen
                      </button>
                    )}
                    <button
                      type="button"
                      className="button button-dark"
                      onClick={() => void handleConflictResolution(conflict, 'local')}
                    >
                      Lokale Version behalten
                    </button>
                  </div>
                </>
              )}
            </article>
          ))}
        </section>
      )}

      {activeTab === 'overview' && (
        <section className="page-content" aria-labelledby="overview-title">
          <div className="welcome-row">
            <div>
              <p className="eyebrow muted">
                {new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
              </p>
              <h2 id="overview-title">Alles im Blick.</h2>
            </div>
            <span className="round-mark" aria-hidden="true">
              e
            </span>
          </div>

          <section className="hero-card" aria-label="Letzter Zählerstand">
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-content">
              <p className="hero-kicker">LETZTE ABLESUNG</p>
              {latestReading && latestMeter ? (
                <>
                  <p className="hero-value">
                    {formatNumber(latestReading.readingValue)} <span>{latestMeter.unit}</span>
                  </p>
                  <p className="hero-description">
                    {latestMeter.label} · {formatDate(latestReading.readingDate)}
                  </p>
                </>
              ) : (
                <>
                  <p className="hero-value hero-empty">
                    Dein Zuhause
                    <br />
                    in Zahlen.
                  </p>
                  <p className="hero-description">Ein Eintrag genügt, um deinen Verlauf zu beginnen.</p>
                </>
              )}
              <button
                className="button button-light"
                onClick={() => {
                  setError('')
                  setShowReadingForm(true)
                }}
                disabled={!activeMeters.length}
                type="button"
              >
                <span aria-hidden="true">＋</span> Zählerstand erfassen
              </button>
            </div>
            <span className="hero-index" aria-hidden="true">
              01 / 03
            </span>
          </section>

          {reminderDue && (
            <aside className="reminder-card" aria-label="Monatliche Ableseerinnerung">
              <span className="reminder-icon" aria-hidden="true">
                ↗
              </span>
              <div>
                <p className="eyebrow">MONATSCHECK · AB DEM 5.</p>
                <p className="reminder-copy">
                  Zeit für eine frische Ablesung. Der Hinweis bleibt, bis alle aktiven Zähler diesen Monat erfasst sind.
                </p>
              </div>
            </aside>
          )}

          <div className="section-heading">
            <div>
              <p className="eyebrow muted">DEINE ZÄHLER</p>
              <h2>Messpunkte</h2>
            </div>
            <button className="text-button" type="button" onClick={() => setActiveTab('meters')}>
              Verwalten <span aria-hidden="true">→</span>
            </button>
          </div>
          {loading ? (
            <p className="empty-card">Deine lokalen Daten werden geladen …</p>
          ) : activeMeters.length ? (
            <div className="meter-grid">
              {activeMeters.map((meter) => (
                <MeterCard key={meter.id} meter={meter} readings={readings} />
              ))}
            </div>
          ) : (
            <div className="empty-card">
              <span className="empty-mark" aria-hidden="true">
                ＋
              </span>
              <h3>Noch keine Zähler eingerichtet</h3>
              <p>Lege deinen Strom- oder Gaszähler an, um mit der Erfassung zu starten.</p>
              <button className="button button-dark" type="button" onClick={() => setShowMeterForm(true)}>
                Ersten Zähler hinzufügen
              </button>
            </div>
          )}
          {(showReadingForm || readingToEdit) && (readingToEdit || activeMeters.length > 0) && (
            <ReadingForm
              meters={readingToEdit ? meters.filter((meter) => meter.id === readingToEdit.meterId) : activeMeters}
              today={today}
              reading={readingToEdit ?? undefined}
              orderBounds={readingOrderConflictForEdit?.readingOrder}
              onSubmit={submitReading}
              onClose={() => {
                setShowReadingForm(false)
                setReadingToEdit(null)
              }}
            />
          )}
          {showMeterForm && <MeterForm onSubmit={submitMeter} onClose={() => setShowMeterForm(false)} />}
        </section>
      )}

      {activeTab === 'meters' && (
        <section className="page-content" aria-labelledby="meters-title">
          <div className="page-intro">
            <p className="eyebrow muted">DEINE MESSPUNKTE</p>
            <h2 id="meters-title">Zähler</h2>
            <p>
              Jeder Zähler behält seine eigene Historie. Bei einem Wechsel archivierst du den alten und legst den neuen
              separat an.
            </p>
          </div>
          <div className="section-actions">
            <button className="button button-dark" type="button" onClick={() => setShowMeterForm(true)}>
              ＋ Zähler hinzufügen
            </button>
            <button
              className="button button-outline"
              type="button"
              onClick={() => setShowReadingForm(true)}
              disabled={!activeMeters.length}
            >
              Ablesung erfassen
            </button>
          </div>
          {activeMeters.length ? (
            <div className="meter-list">
              {activeMeters.map((meter) => {
                const count = readings.filter((reading) => reading.meterId === meter.id).length
                return (
                  <article className="meter-manage-card" key={meter.id}>
                    <MeterCard meter={meter} readings={readings} />
                    <div className="meter-manage-footer">
                      <span>
                        {count} {count === 1 ? 'Ablesung' : 'Ablesungen'}
                      </span>
                      <button
                        className="text-button muted-action"
                        type="button"
                        onClick={() => void handleArchive(meter)}
                      >
                        Zähler archivieren
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="empty-card">
              <h3>Keine aktiven Zähler</h3>
              <p>Archivierte Zählerstände bleiben in deinem Verlauf sichtbar.</p>
            </div>
          )}
          {showMeterForm && <MeterForm onSubmit={submitMeter} onClose={() => setShowMeterForm(false)} />}
          {(showReadingForm || readingToEdit) && (readingToEdit || activeMeters.length > 0) && (
            <ReadingForm
              meters={readingToEdit ? meters.filter((meter) => meter.id === readingToEdit.meterId) : activeMeters}
              today={today}
              reading={readingToEdit ?? undefined}
              orderBounds={readingOrderConflictForEdit?.readingOrder}
              onSubmit={submitReading}
              onClose={() => {
                setShowReadingForm(false)
                setReadingToEdit(null)
              }}
            />
          )}
        </section>
      )}

      {activeTab === 'history' && (
        <section className="page-content" aria-labelledby="history-title">
          <div className="page-intro">
            <p className="eyebrow muted">VERLAUF</p>
            <h2 id="history-title">Deine Historie</h2>
            <p>Ablesungen in m³ und abgerechnete Gas-kWh bleiben getrennte Werte.</p>
          </div>

          <div className="section-heading history-heading">
            <div>
              <p className="eyebrow muted">ZÄHLERSTÄNDE</p>
              <h3>Ablesungen</h3>
            </div>
            <button
              className="text-button"
              type="button"
              onClick={() => setShowReadingForm(true)}
              disabled={!activeMeters.length}
            >
              ＋ Erfassen
            </button>
          </div>
          {readings.length ? (
            <div className="history-list">
              {readings.map((reading) => {
                const meter = meters.find((item) => item.id === reading.meterId)
                return (
                  <article className="history-row" key={reading.id}>
                    <span className={`energy-marker ${meter?.energyType ?? 'electricity'}`} />
                    <div className="history-main">
                      <strong>{meter?.label ?? 'Archivierter Zähler'}</strong>
                      <span>
                        {formatDate(reading.readingDate)}
                        {reading.note ? ` · ${reading.note}` : ''}
                      </span>
                    </div>
                    <strong className="history-value">
                      {formatNumber(reading.readingValue)} <small>{meter?.unit}</small>
                    </strong>
                  </article>
                )
              })}
            </div>
          ) : (
            <p className="empty-card compact-empty">Noch keine Ablesungen gespeichert.</p>
          )}

          <div className="section-heading history-heading">
            <div>
              <p className="eyebrow muted">GAS · RECHNUNG</p>
              <h3>Abgerechnete kWh</h3>
            </div>
            <button className="text-button" type="button" onClick={() => setShowBillingForm(true)}>
              ＋ Erfassen
            </button>
          </div>
          {billingPeriods.length ? (
            <div className="history-list">
              {billingPeriods.map((period) => (
                <article className="history-row" key={period.id}>
                  <span className="energy-marker gas" />
                  <div className="history-main">
                    <strong>
                      {formatDate(period.periodStart)} – {formatDate(period.periodEnd)}
                    </strong>
                    <span>{period.note || 'Abrechnungszeitraum'}</span>
                  </div>
                  <strong className="history-value">
                    {formatNumber(period.consumptionKwh)} <small>kWh</small>
                  </strong>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-card compact-empty">Rechnungswerte kannst du unabhängig von m³-Ablesungen ergänzen.</p>
          )}
          {(showReadingForm || readingToEdit) && (readingToEdit || activeMeters.length > 0) && (
            <ReadingForm
              meters={readingToEdit ? meters.filter((meter) => meter.id === readingToEdit.meterId) : activeMeters}
              today={today}
              reading={readingToEdit ?? undefined}
              orderBounds={readingOrderConflictForEdit?.readingOrder}
              onSubmit={submitReading}
              onClose={() => {
                setShowReadingForm(false)
                setReadingToEdit(null)
              }}
            />
          )}
          {showBillingForm && <BillingForm onSubmit={submitBillingPeriod} onClose={() => setShowBillingForm(false)} />}
        </section>
      )}

      <nav className="bottom-nav" aria-label="Hauptnavigation">
        <NavButton label="Übersicht" tab="overview" activeTab={activeTab} onSelect={setActiveTab} symbol="⌂" />
        <NavButton label="Zähler" tab="meters" activeTab={activeTab} onSelect={setActiveTab} symbol="◉" />
        <NavButton label="Verlauf" tab="history" activeTab={activeTab} onSelect={setActiveTab} symbol="↗" />
      </nav>
    </main>
  )
}

type MeterCardProps = {
  meter: Meter
  readings: Array<MeterReading>
}

function MeterCard({ meter, readings }: MeterCardProps) {
  const ownReadings = readings.filter((reading) => reading.meterId === meter.id)
  const latest = ownReadings[0]
  const consumption = getMeterConsumption(meter.id, readings)

  return (
    <article className={`meter-card ${meter.energyType}`}>
      <div className="meter-card-top">
        <span className={`energy-marker ${meter.energyType}`} />
        <span className="meter-type">
          {meter.energyType === 'gas' ? 'GAS' : 'STROM'} · {meter.unit}
        </span>
        <span className="meter-index">{meter.energyType === 'gas' ? '02' : '01'}</span>
      </div>
      <h3>{meter.label}</h3>
      {latest ? (
        <>
          <p className="meter-reading">
            {formatNumber(latest.readingValue)} <span>{meter.unit}</span>
          </p>
          <div className="meter-card-bottom">
            <span>{formatDate(latest.readingDate)}</span>
            <span className="consumption-pill">
              {consumption === null ? 'Erste Ablesung' : `+${formatNumber(consumption)} ${meter.unit}`}
            </span>
          </div>
        </>
      ) : (
        <div className="meter-card-bottom no-reading">
          <span>Noch keine Ablesung</span>
          <span className="consumption-pill">Start</span>
        </div>
      )}
    </article>
  )
}

type MeterFormProps = {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}

function MeterForm({ onSubmit, onClose }: MeterFormProps) {
  const [energyType, setEnergyType] = useState<EnergyType>('electricity')
  return (
    <form className="entry-card" onSubmit={onSubmit}>
      <EntryHeading eyebrow="MESSPUNKT ANLEGEN" title="Neuer Zähler" onClose={onClose} />
      <label>
        Energieträger
        <select
          name="energyType"
          value={energyType}
          onChange={(event) => setEnergyType(event.target.value as EnergyType)}
        >
          <option value="electricity">Strom · kWh</option>
          <option value="gas">Gas · m³</option>
        </select>
      </label>
      <label>
        Bezeichnung
        <input
          name="label"
          type="text"
          maxLength={80}
          placeholder={energyType === 'gas' ? 'Gaszähler' : 'Stromzähler'}
          required
        />
      </label>
      <p className="form-hint">
        Die Einheit wird passend zum Energieträger gesetzt. Einen Zählerwechsel bildest du durch Archivieren und einen
        neuen Zähler ab.
      </p>
      <button className="button button-dark full-width" type="submit">
        Zähler hinzufügen
      </button>
    </form>
  )
}

type ReadingFormProps = {
  meters: Array<Meter>
  today: string
  reading?: MeterReading
  orderBounds?: MeterReadingOrderBounds
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}

function ReadingForm({ meters, today, reading, orderBounds, onSubmit, onClose }: ReadingFormProps) {
  const previousValue = orderBounds?.previousReading?.readingValue
  const nextValue = orderBounds?.nextReading?.readingValue

  return (
    <form className="entry-card" onSubmit={onSubmit}>
      <EntryHeading
        eyebrow={reading ? 'KONFLIKT AUFLÖSEN' : 'NEUER EINTRAG'}
        title={reading ? 'Zählerstand korrigieren' : 'Zählerstand'}
        onClose={onClose}
      />
      <label>
        Zähler
        <select name="meterId" required defaultValue={reading?.meterId ?? meters[0]?.id} disabled={Boolean(reading)}>
          {meters.map((meter) => (
            <option key={meter.id} value={meter.id}>
              {meter.label} · {meter.unit}
            </option>
          ))}
        </select>
      </label>
      <div className="form-row">
        <label>
          Ablesedatum
          <input
            name="readingDate"
            type="date"
            defaultValue={reading?.readingDate ?? today}
            required
            disabled={Boolean(reading)}
          />
        </label>
        <label>
          Zählerstand
          <input
            name="readingValue"
            type="number"
            max={nextValue}
            min={previousValue ?? 0}
            step="0.001"
            inputMode="decimal"
            placeholder="0,000"
            defaultValue={reading?.readingValue}
            required
          />
        </label>
      </div>
      {orderBounds && (
        <p className="form-hint">Das Ablesedatum bleibt unverändert. {describeReadingOrderBounds(orderBounds)}</p>
      )}
      <label>
        Notiz <span className="optional">optional</span>
        <input
          name="note"
          type="text"
          maxLength={240}
          placeholder="Zum Beispiel nach dem Urlaub"
          defaultValue={reading?.note}
        />
      </label>
      <button className="button button-dark full-width" type="submit">
        {reading ? 'Korrigierten Stand speichern' : 'Stand speichern'}
      </button>
    </form>
  )
}

type BillingFormProps = {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}

function BillingForm({ onSubmit, onClose }: BillingFormProps) {
  return (
    <form className="entry-card" onSubmit={onSubmit}>
      <EntryHeading eyebrow="RECHNUNGSDATEN" title="Gasverbrauch in kWh" onClose={onClose} />
      <div className="form-row">
        <label>
          Zeitraum von
          <input name="periodStart" type="date" required />
        </label>
        <label>
          Zeitraum bis
          <input name="periodEnd" type="date" required />
        </label>
      </div>
      <label>
        Verbrauch
        <input name="consumptionKwh" type="number" min="0" step="0.001" inputMode="decimal" required />
      </label>
      <label>
        Notiz <span className="optional">optional</span>
        <input name="note" type="text" maxLength={240} />
      </label>
      <button className="button button-dark full-width" type="submit">
        Wert speichern
      </button>
    </form>
  )
}

type EntryHeadingProps = {
  eyebrow: string
  title: string
  onClose: () => void
}

function EntryHeading({ eyebrow, title, onClose }: EntryHeadingProps) {
  return (
    <div className="entry-heading">
      <div>
        <p className="eyebrow muted">{eyebrow}</p>
        <h3>{title}</h3>
      </div>
      <button className="close-button" type="button" aria-label="Formular schließen" onClick={onClose}>
        ×
      </button>
    </div>
  )
}

type NavButtonProps = {
  label: string
  tab: ActiveTab
  activeTab: ActiveTab
  symbol: string
  onSelect: (tab: ActiveTab) => void
}

function NavButton({ label, tab, activeTab, symbol, onSelect }: NavButtonProps) {
  const active = tab === activeTab
  return (
    <button
      className={`nav-button${active ? ' active' : ''}`}
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={() => onSelect(tab)}
    >
      <span className="nav-symbol" aria-hidden="true">
        {symbol}
      </span>
      <span>{label}</span>
    </button>
  )
}

function describeConflict(conflict: EnergySyncConflictRecord): string {
  const record = conflict.localRecord
  if (conflict.reason === 'reading-order' && isMeterReadingRecord(record)) {
    return `Der Zählerstand ${formatNumber(record.readingValue)} vom ${formatDate(record.readingDate)} widerspricht dem serverseitigen Verlauf.`
  }
  if ('label' in record) {
    return `Der Zähler „${record.label}“ wurde auf mehreren Geräten geändert.`
  }
  if ('readingDate' in record) {
    return `Der Zählerstand vom ${formatDate(record.readingDate)} wurde auf mehreren Geräten geändert.`
  }
  return `Der Abrechnungszeitraum ${formatDate(record.periodStart)} bis ${formatDate(record.periodEnd)} wurde auf mehreren Geräten geändert.`
}

function describeReadingOrderBounds(bounds: MeterReadingOrderBounds): string {
  const lower = bounds.previousReading
    ? `mindestens ${formatNumber(bounds.previousReading.readingValue)}`
    : 'mindestens 0'
  const upper = bounds.nextReading
    ? `höchstens ${formatNumber(bounds.nextReading.readingValue)}`
    : 'kein oberer Grenzwert'
  return `Für dieses Datum muss der Stand ${lower} und ${upper} betragen.`
}

function isMeterReadingRecord(record: EnergySyncConflictRecord['localRecord']): record is MeterReading {
  return 'readingDate' in record
}

export default App
