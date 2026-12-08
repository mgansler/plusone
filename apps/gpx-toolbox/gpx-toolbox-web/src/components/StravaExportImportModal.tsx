import i18n from 'i18next'
import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { type QueryKey, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'

import { ActivityType, importGpx, importGpxActivity, ImportRouteUploadDtoSource } from '@plusone/gpx-toolbox-api-client'

import {
  filterActivitiesWithTrack,
  readStravaActivityExport,
  readStravaExport,
  type StravaActivityExport,
  type StravaExport,
} from '../utils/stravaExport'

import { Modal, modalStyles } from './Modal'

type StravaExportImportModalProps = {
  /** Queries to refetch after the import */
  invalidateQueryKeys: Array<QueryKey>
  onClose: () => void
}

type ImportKind = 'routes' | 'activities' | 'both'
type ImportPhaseKind = Exclude<ImportKind, 'both'>
type ImportItem = {
  name: string
  filename: string
  file?: File
  activityType?: ActivityType | null
  stravaActivityId?: string
}
type ImportPhase = { kind: ImportPhaseKind; items: Array<ImportItem> }

type ImportResult = {
  kind: ImportKind
  routesImported: number
  activitiesImported: number
  /** Routes the user already had, nothing was created for them */
  duplicates: number
  failed: Array<{ name: string; reason: string }>
  cancelled: boolean
  /** Why the import stopped by itself, if it did */
  abortReason: string | null
  total: number
}

/** Failed imports listed in the result, the rest is counted */
const MAX_LISTED_FAILURES = 10

function isActivityType(value: unknown): value is ActivityType {
  return typeof value === 'string' && Object.values(ActivityType).includes(value as ActivityType)
}

/** The message of a failed request: Nest answers with JSON, anything else is shown as it is */
function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const data: unknown = error.response?.data
    const message =
      typeof data === 'object' && data !== null ? (data as { message?: string | Array<string> }).message : data
    if (message) return Array.isArray(message) ? message.join(', ') : String(message)
    if (error.response) return i18n.t('stravaImport.error', { status: error.response.status })
  }
  return error instanceof Error ? error.message : i18n.t('stravaImport.unknownError')
}

/**
 * Imports routes, activities, or both from a Strava export. When importing both, routes are uploaded first so
 * activities can be matched to them.
 */
export function StravaExportImportModal({ invalidateQueryKeys, onClose }: StravaExportImportModalProps) {
  const { t } = useTranslation()
  const [kind, setKind] = useState<ImportKind | null>('routes')
  const [stravaExport, setStravaExport] = useState<StravaExport | null>(null)
  const [activityExport, setActivityExport] = useState<StravaActivityExport | null>(null)
  const [skipActivitiesWithoutTrack, setSkipActivitiesWithoutTrack] = useState(true)
  const [skipVirtualActivities, setSkipVirtualActivities] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<{
    done: number
    total: number
    kind: ImportPhaseKind
    current: number
    phaseTotal: number
  } | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const cancelled = useRef(false)
  const queryClient = useQueryClient()

  // Closing the dialog stops an import that is still running
  useEffect(
    () => () => {
      cancelled.current = true
    },
    [],
  )

  const routes: Array<ImportItem> = (stravaExport?.routes ?? []).map((route) => ({
    ...route,
    file: stravaExport?.gpxFiles.get(route.filename),
  }))
  const activities: Array<ImportItem> = activityExport
    ? filterActivitiesWithTrack(activityExport, skipActivitiesWithoutTrack, skipVirtualActivities).map((activity) => ({
        ...activity,
        file: activityExport.trackFiles.get(activity.filename),
      }))
    : []
  const items =
    kind === null ? [] : kind === 'routes' ? routes : kind === 'activities' ? activities : [...routes, ...activities]
  const phases: Array<ImportPhase> =
    kind === 'both'
      ? [
          { kind: 'routes', items: routes },
          { kind: 'activities', items: activities },
        ]
      : kind
        ? [{ kind, items: kind === 'routes' ? routes : activities }]
        : []
  const missing = items.filter((item) => !item.file).length
  const missingRoutes = routes.filter((item) => !item.file).length
  const activitiesWithoutTrack =
    activityExport?.activities.filter((activity) => !activityExport.trackFiles.has(activity.filename)).length ?? 0
  const hasExport =
    kind === null
      ? false
      : kind === 'routes'
        ? stravaExport !== null
        : kind === 'activities'
          ? activityExport !== null
          : stravaExport !== null && activityExport !== null
  const importing = progress !== null && result === null

  async function handleFolder(event: ChangeEvent<HTMLInputElement>) {
    if (!kind) return

    const files = Array.from(event.target.files ?? [])
    setError(null)
    setStravaExport(null)
    setActivityExport(null)
    if (files.length === 0) return

    try {
      if (kind === 'routes') {
        const found = await readStravaExport(files)
        if (!found) {
          setError(t('stravaImport.noRoutesCsv'))
        } else if (found.routes.length === 0) {
          setError(t('stravaImport.emptyRoutesCsv'))
        } else {
          setStravaExport(found)
        }
      } else if (kind === 'activities') {
        const found = await readStravaActivityExport(files)
        if (!found) {
          setError(t('stravaImport.noActivitiesCsv'))
        } else if (found.activities.length === 0) {
          setError(t('stravaImport.emptyActivitiesCsv'))
        } else {
          setActivityExport(found)
        }
      } else {
        const [routesFound, activitiesFound] = await Promise.all([
          readStravaExport(files),
          readStravaActivityExport(files),
        ])
        if (!routesFound) {
          setError(t('stravaImport.noRoutesCsv'))
        } else if (!activitiesFound) {
          setError(t('stravaImport.noActivitiesCsv'))
        } else {
          setStravaExport(routesFound)
          setActivityExport(activitiesFound)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('stravaImport.readError'))
    }
  }

  async function startImport() {
    if (!kind) return

    cancelled.current = false
    const total = phases.reduce((sum, phase) => sum + phase.items.length, 0)
    const firstPhase = phases.find((phase) => phase.items.length > 0)
    if (!firstPhase) return
    const outcome: ImportResult = {
      kind,
      routesImported: 0,
      activitiesImported: 0,
      duplicates: 0,
      failed: [],
      cancelled: false,
      abortReason: null,
      total,
    }
    setProgress({ done: 0, total, kind: firstPhase.kind, current: 1, phaseTotal: firstPhase.items.length })

    let done = 0
    for (const phase of phases) {
      if (cancelled.current) {
        outcome.cancelled = true
        break
      }

      for (const [index, item] of phase.items.entries()) {
        if (cancelled.current) {
          outcome.cancelled = true
          break
        }
        setProgress({ done, total, kind: phase.kind, current: index + 1, phaseTotal: phase.items.length })

        if (!item.file) {
          outcome.failed.push({
            name: item.name,
            reason:
              phase.kind === 'activities' && !item.filename
                ? t('stravaImport.activityTrackMissing')
                : t('stravaImport.fileMissing', { filename: item.filename }),
          })
          done++
          continue
        }

        try {
          if (phase.kind === 'activities') {
            await importGpxActivity({
              file: item.file,
              title: item.name || undefined,
              activityType: 'activityType' in item && isActivityType(item.activityType) ? item.activityType : undefined,
              stravaActivityId: item.stravaActivityId,
            })
            outcome.activitiesImported++
          } else {
            const created = await importGpx({
              file: item.file,
              name: item.name || undefined,
              source: ImportRouteUploadDtoSource.manualImport,
              skipDuplicate: true,
            })

            // A server without the duplicate check ignores the option and does not report the flag.
            if (typeof created.duplicate !== 'boolean') {
              outcome.routesImported++
              outcome.abortReason = t('stravaImport.serverOld')
            } else if (created.duplicate) {
              outcome.duplicates++
            } else {
              outcome.routesImported++
            }
          }
        } catch (err) {
          outcome.failed.push({ name: item.name, reason: errorMessage(err) })
        }
        done++
        if (outcome.abortReason) break
      }

      if (cancelled.current) {
        outcome.cancelled = true
        break
      }
      if (outcome.abortReason) break
    }

    for (const queryKey of invalidateQueryKeys) {
      void queryClient.invalidateQueries({ queryKey })
    }
    setResult(outcome)
  }

  return (
    <Modal title={t('stravaImport.title')} onClose={onClose} maxWidth={480}>
      {result ? (
        <div role="status" style={styles.body}>
          <p style={styles.summary}>
            {result.cancelled || result.abortReason ? t('stravaImport.cancelled') : t('stravaImport.finished')}
          </p>
          {result.abortReason && (
            <div role="alert" style={{ ...modalStyles.error, margin: 0 }}>
              {result.abortReason}
            </div>
          )}
          <ul style={styles.list}>
            {result.kind === 'both' ? (
              <>
                <li>{t('stravaImport.routesImported', { count: result.routesImported })}</li>
                <li>{t('stravaImport.activitiesImported', { count: result.activitiesImported })}</li>
              </>
            ) : (
              <li>
                {t(result.kind === 'activities' ? 'stravaImport.activitiesImported' : 'stravaImport.routesImported', {
                  count: result.kind === 'activities' ? result.activitiesImported : result.routesImported,
                })}
              </li>
            )}
            {result.duplicates > 0 && <li>{t('stravaImport.skipped', { count: result.duplicates })}</li>}
            {result.failed.length > 0 && <li>{t('stravaImport.failed', { count: result.failed.length })}</li>}
            {(result.cancelled || result.abortReason) && (
              <li>
                {t('stravaImport.remaining', {
                  count:
                    result.total -
                    result.routesImported -
                    result.activitiesImported -
                    result.duplicates -
                    result.failed.length,
                })}
              </li>
            )}
          </ul>
          {result.failed.length > 0 && (
            <ul style={styles.failures}>
              {result.failed.slice(0, MAX_LISTED_FAILURES).map((failure, index) => (
                <li key={index}>
                  {failure.name || t('stravaImport.noName')}: {failure.reason}
                </li>
              ))}
              {result.failed.length > MAX_LISTED_FAILURES && (
                <li>{t('stravaImport.andMore', { count: result.failed.length - MAX_LISTED_FAILURES })}</li>
              )}
            </ul>
          )}
          <div style={modalStyles.actions}>
            <button type="button" onClick={onClose} style={modalStyles.submitButton}>
              {t('stravaImport.close')}
            </button>
          </div>
        </div>
      ) : importing ? (
        <div style={styles.body}>
          <p style={styles.summary}>
            {t(progress.kind === 'activities' ? 'stravaImport.activitiesImporting' : 'stravaImport.routesImporting', {
              current: progress.current,
              total: progress.phaseTotal,
            })}
          </p>
          <progress
            value={progress.done}
            max={progress.total}
            aria-label={t('stravaImport.progress')}
            style={styles.progress}
          />
          <div style={modalStyles.actions}>
            <button
              type="button"
              onClick={() => {
                cancelled.current = true
              }}
              style={modalStyles.cancelButton}
            >
              {t('stravaImport.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <div style={styles.body}>
          <div style={styles.modeGroup}>
            <span>{t('stravaImport.exportType')}</span>
            <div role="group" aria-label={t('stravaImport.exportType')} style={styles.modeOptions}>
              <label style={styles.modeOption}>
                <input
                  type="checkbox"
                  checked={kind === 'routes' || kind === 'both'}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    setKind((currentKind) => {
                      const includeActivities = currentKind === 'activities' || currentKind === 'both'
                      return checked ? (includeActivities ? 'both' : 'routes') : includeActivities ? 'activities' : null
                    })
                    setError(null)
                  }}
                />
                {t('stravaImport.routes')}
              </label>
              <label style={styles.modeOption}>
                <input
                  type="checkbox"
                  checked={kind === 'activities' || kind === 'both'}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    setKind((currentKind) => {
                      const includeRoutes = currentKind === 'routes' || currentKind === 'both'
                      return checked ? (includeRoutes ? 'both' : 'activities') : includeRoutes ? 'routes' : null
                    })
                    setError(null)
                  }}
                />
                {t('stravaImport.activities')}
              </label>
            </div>
          </div>
          {kind && (
            <p style={styles.text}>
              <Trans
                i18nKey={
                  kind === 'both'
                    ? 'stravaImport.bothDescription'
                    : kind === 'activities'
                      ? 'stravaImport.activityDescription'
                      : 'stravaImport.description'
                }
                components={{ code: <code /> }}
              />
            </p>
          )}

          <label style={styles.picker}>
            <input
              type="file"
              // Selecting a folder is not part of the typed attributes of the input element
              {...({ webkitdirectory: '' } as object)}
              multiple
              disabled={!kind}
              onChange={handleFolder}
              style={{ display: 'none' }}
            />
            <span style={!kind ? { opacity: 0.5 } : undefined}>
              {hasExport ? t('stravaImport.selectOtherFolder') : t('stravaImport.selectFolder')}
            </span>
          </label>

          {error && (
            <div role="alert" style={{ ...modalStyles.error, margin: 0 }}>
              {error}
            </div>
          )}

          {kind && hasExport && (
            <p role="status" style={styles.text}>
              {(kind === 'routes' || kind === 'both') && t('stravaImport.routesFound', { count: routes.length })}
              {kind === 'both' && ' '}
              {(kind === 'activities' || kind === 'both') &&
                t('stravaImport.activitiesFound', { count: activityExport?.activities.length ?? 0 })}
              {(kind === 'routes' || kind === 'both') && missingRoutes > 0 && (
                <> {t('stravaImport.missingGpx', { count: missingRoutes })}</>
              )}
              {(kind === 'activities' || kind === 'both') && activitiesWithoutTrack > 0 && (
                <> {t('stravaImport.activitiesWithoutTrack', { count: activitiesWithoutTrack })}</>
              )}
            </p>
          )}

          {(kind === 'activities' || kind === 'both') && activityExport && (
            <>
              <label style={styles.filter}>
                <input
                  type="checkbox"
                  checked={skipActivitiesWithoutTrack}
                  onChange={(event) => setSkipActivitiesWithoutTrack(event.target.checked)}
                />
                {t('stravaImport.skipActivitiesWithoutTrack')}
              </label>
              <label style={styles.filter}>
                <input
                  type="checkbox"
                  checked={skipVirtualActivities}
                  onChange={(event) => setSkipVirtualActivities(event.target.checked)}
                />
                {t('stravaImport.skipVirtualActivities')}
              </label>
            </>
          )}

          <div style={modalStyles.actions}>
            <button type="button" onClick={onClose} style={modalStyles.cancelButton}>
              {t('stravaImport.cancel')}
            </button>
            <button
              type="button"
              disabled={!kind || !hasExport || items.length === 0 || missing === items.length}
              onClick={startImport}
              style={{
                ...modalStyles.submitButton,
                opacity: kind && hasExport && items.length > 0 && missing < items.length ? 1 : 0.5,
              }}
            >
              {t('stravaImport.import')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

const styles = {
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  } as const,
  text: {
    margin: 0,
    fontSize: 13,
    lineHeight: 1.5,
    color: '#475569',
  } as const,
  picker: {
    border: '2px dashed #cbd5e1',
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    padding: '1rem',
    textAlign: 'center',
    fontSize: 13,
    color: '#334155',
    cursor: 'pointer',
  } as const,
  modeGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    fontSize: 13,
    fontWeight: 600,
    color: '#334155',
  } as const,
  modeOptions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 16,
  } as const,
  modeOption: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    fontWeight: 400,
    cursor: 'pointer',
  } as const,
  filter: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    color: '#334155',
  } as const,
  summary: {
    margin: 0,
    fontSize: 14,
    fontWeight: 600,
    color: '#1e293b',
  } as const,
  list: {
    margin: 0,
    paddingLeft: '1.25rem',
    fontSize: 13,
    lineHeight: 1.6,
    color: '#334155',
  } as const,
  failures: {
    margin: 0,
    paddingLeft: '1.25rem',
    fontSize: 12,
    lineHeight: 1.5,
    color: '#b91c1c',
  } as const,
  progress: {
    width: '100%',
  } as const,
}
