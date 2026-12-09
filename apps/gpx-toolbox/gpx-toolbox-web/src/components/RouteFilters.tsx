import { useTranslation } from 'react-i18next'

import { ActivityType } from '@plusone/gpx-toolbox-api-client'

export type RouteFilterValues = {
  name: string
  minDistance: string
  maxDistance: string
  minElevation: string
  maxElevation: string
  activityTypes: Array<ActivityType>
  status: string
  source: string
}

type RouteFiltersProps = {
  values: RouteFilterValues
  onChange: (updates: Partial<RouteFilterValues>) => void
  onReset: () => void
}

const STATUSES = ['planned', 'ridden', 'foundOnline'] as const
const SOURCES = ['stravaRoute', 'stravaActivity', 'manualImport'] as const

export function RouteFilters({ values, onChange, onReset }: RouteFiltersProps) {
  const { t } = useTranslation()
  const activeFilters: Array<{ key: string; label: string; clear: () => void }> = []

  if (values.name.trim()) {
    activeFilters.push({
      key: 'name',
      label: `${t('nearby.name')}: ${values.name}`,
      clear: () => onChange({ name: '' }),
    })
  }
  if (values.minDistance || values.maxDistance) {
    activeFilters.push({
      key: 'distance',
      label: `${t('nearby.distance')}: ${values.minDistance || '0'}–${values.maxDistance || '∞'} km`,
      clear: () => onChange({ minDistance: '', maxDistance: '' }),
    })
  }
  if (values.minElevation || values.maxElevation) {
    activeFilters.push({
      key: 'elevation',
      label: `${t('nearby.elevation')}: ${values.minElevation || '0'}–${values.maxElevation || '∞'} m`,
      clear: () => onChange({ minElevation: '', maxElevation: '' }),
    })
  }
  if (values.activityTypes.length) {
    activeFilters.push({
      key: 'activityTypes',
      label: `${t('nearby.activityType')}: ${values.activityTypes.join(', ')}`,
      clear: () => onChange({ activityTypes: [] }),
    })
  }
  if (values.status) {
    activeFilters.push({
      key: 'status',
      label: `${t('nearby.status')}: ${t(`routeStatus.${values.status}`)}`,
      clear: () => onChange({ status: '' }),
    })
  }
  if (values.source) {
    activeFilters.push({
      key: 'source',
      label: `${t('nearby.source')}: ${t(`nearby.sources.${values.source}`)}`,
      clear: () => onChange({ source: '' }),
    })
  }
  return (
    <section style={styles.section} aria-labelledby="route-filters-title">
      <h3 id="route-filters-title" style={styles.heading}>
        {t('nearby.routeFilters')}
      </h3>

      <label htmlFor="route-name" style={styles.label}>
        {t('nearby.name')}
      </label>
      <input
        id="route-name"
        type="search"
        value={values.name}
        onChange={(event) => onChange({ name: event.target.value })}
        style={styles.input}
      />

      <div style={styles.fieldGroup}>
        <span style={styles.label}>{t('nearby.distance')} (km)</span>
        <div style={styles.rangeRow}>
          <label style={styles.visuallyHidden} htmlFor="route-min-distance">
            {t('nearby.minimum')} {t('nearby.distance')}
          </label>
          <input
            id="route-min-distance"
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            placeholder={t('nearby.minimum')}
            value={values.minDistance}
            onChange={(event) => onChange({ minDistance: event.target.value })}
            style={styles.input}
          />
          <label style={styles.visuallyHidden} htmlFor="route-max-distance">
            {t('nearby.maximum')} {t('nearby.distance')}
          </label>
          <input
            id="route-max-distance"
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            placeholder={t('nearby.maximum')}
            value={values.maxDistance}
            onChange={(event) => onChange({ maxDistance: event.target.value })}
            style={styles.input}
          />
        </div>
      </div>

      <div style={styles.fieldGroup}>
        <span style={styles.label}>{t('nearby.elevation')} (m)</span>
        <div style={styles.rangeRow}>
          <label style={styles.visuallyHidden} htmlFor="route-min-elevation">
            {t('nearby.minimum')} {t('nearby.elevation')}
          </label>
          <input
            id="route-min-elevation"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            placeholder={t('nearby.minimum')}
            value={values.minElevation}
            onChange={(event) => onChange({ minElevation: event.target.value })}
            style={styles.input}
          />
          <label style={styles.visuallyHidden} htmlFor="route-max-elevation">
            {t('nearby.maximum')} {t('nearby.elevation')}
          </label>
          <input
            id="route-max-elevation"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            placeholder={t('nearby.maximum')}
            value={values.maxElevation}
            onChange={(event) => onChange({ maxElevation: event.target.value })}
            style={styles.input}
          />
        </div>
      </div>

      <details style={styles.moreFilters}>
        <summary style={styles.summary}>{t('nearby.moreFilters')}</summary>
        <label htmlFor="route-activity-types" style={styles.label}>
          {t('nearby.activityType')}
        </label>
        <select
          id="route-activity-types"
          multiple
          size={10}
          value={values.activityTypes}
          onChange={(event) =>
            onChange({
              activityTypes: Array.from(event.currentTarget.selectedOptions, (option) => option.value as ActivityType),
            })
          }
          style={{ ...styles.input, ...styles.multipleSelect }}
        >
          {Object.values(ActivityType).map((activityType) => (
            <option key={activityType} value={activityType}>
              {activityType}
            </option>
          ))}
        </select>

        <label htmlFor="route-status" style={styles.label}>
          {t('nearby.status')}
        </label>
        <select
          id="route-status"
          value={values.status}
          onChange={(event) => onChange({ status: event.target.value })}
          style={styles.input}
        >
          <option value="">{t('nearby.allStatuses')}</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`routeStatus.${status}`)}
            </option>
          ))}
        </select>

        <label htmlFor="route-source" style={styles.label}>
          {t('nearby.source')}
        </label>
        <select
          id="route-source"
          value={values.source}
          onChange={(event) => onChange({ source: event.target.value })}
          style={styles.input}
        >
          <option value="">{t('nearby.allSources')}</option>
          {SOURCES.map((source) => (
            <option key={source} value={source}>
              {t(`nearby.sources.${source}`)}
            </option>
          ))}
        </select>
      </details>

      {activeFilters.length > 0 && (
        <div style={styles.activeFilters} aria-label={t('nearby.activeFilters')}>
          {activeFilters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={filter.clear}
              aria-label={`${t('nearby.removeFilter')}: ${filter.label}`}
              style={styles.filterChip}
            >
              {filter.label} ×
            </button>
          ))}
          <button type="button" onClick={onReset} style={styles.resetButton}>
            {t('nearby.clearFilters')}
          </button>
        </div>
      )}
    </section>
  )
}

const styles = {
  section: {
    marginBottom: 16,
    paddingTop: 12,
    borderTop: '1px solid #e0e0e0',
  } as const,
  heading: {
    margin: '0 0 12px',
    fontSize: 15,
  } as const,
  label: {
    display: 'block',
    marginBottom: 4,
    fontSize: 13,
    fontWeight: 500,
    color: '#555',
  } as const,
  input: {
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    padding: '7px 9px',
    marginBottom: 10,
    fontSize: 14,
    border: '1px solid #ccc',
    borderRadius: 4,
  } as const,
  fieldGroup: {
    marginBottom: 2,
  } as const,
  rangeRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 8,
  } as const,
  multipleSelect: {
    padding: 4,
  } as const,
  moreFilters: {
    marginTop: 4,
  } as const,
  summary: {
    marginBottom: 12,
    color: '#555',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
  } as const,
  activeFilters: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  } as const,
  filterChip: {
    padding: '4px 8px',
    border: '1px solid #bbdefb',
    borderRadius: 14,
    backgroundColor: '#e3f2fd',
    color: '#174d78',
    fontSize: 12,
    cursor: 'pointer',
  } as const,
  resetButton: {
    padding: '4px 0',
    border: 'none',
    background: 'none',
    color: '#1976d2',
    fontSize: 12,
    textDecoration: 'underline',
    cursor: 'pointer',
  } as const,
  visuallyHidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: 'hidden',
    clip: 'rect(0, 0, 0, 0)',
    whiteSpace: 'nowrap',
    border: 0,
  } as const,
}
