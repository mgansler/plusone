import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { useGetAdminCareEntriesInfinite } from '@plusone/trailcare-api-client'

import { CARE_TYPE_LABEL, TRAIL_CONDITION_LABEL } from '../lib/care-types'
import { formatDateTime, formatTime, formatWeekday } from '../lib/format'

export function ActivityLogAdmin() {
  const { data, fetchNextPage, hasNextPage, isError, isFetchingNextPage, isLoading } = useGetAdminCareEntriesInfinite(
    undefined,
    { query: { getNextPageParam: (lastPage) => lastPage.lastCursor } },
  )
  const [currentPage, setCurrentPage] = useState(0)

  if (isLoading) {
    return <p className="hint">Aktivitäten werden geladen…</p>
  }

  if (isError && !data) {
    return (
      <p className="hint" role="alert">
        Aktivitäten konnten nicht geladen werden.
      </p>
    )
  }

  if (!data) {
    return <p className="hint">Aktivitäten werden geladen…</p>
  }

  const firstPage = data.pages[0]
  if (!firstPage.totalCount) {
    return <p className="hint">Es gibt noch keine Aktivitäten.</p>
  }

  const pageCount = Math.ceil(firstPage.totalCount / firstPage.pageSize)
  const pageIndex = Math.min(currentPage, pageCount - 1)
  const pageEntries = data.pages[pageIndex]?.content ?? []

  const goToNextPage = async () => {
    const nextPageIndex = pageIndex + 1
    if (nextPageIndex < data.pages.length) {
      setCurrentPage(nextPageIndex)
      return
    }

    const result = await fetchNextPage()
    if (result.isSuccess && result.data.pages[nextPageIndex]) {
      setCurrentPage(nextPageIndex)
    }
  }

  return (
    <div className="admin-activity-log">
      <p className="hint">Neueste Pflegeaktionen zuerst</p>
      <div className="admin-activity-table-scroll">
        <table className="admin-activity-table" aria-label="Letzte Aktivitäten">
          <colgroup>
            <col className="admin-activity-date-column" />
            <col className="admin-activity-trail-column" />
            <col className="admin-activity-action-column" />
            <col className="admin-activity-note-column" />
            <col className="admin-activity-person-column" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Wann</th>
              <th scope="col">Trail</th>
              <th scope="col">Aktion</th>
              <th scope="col">Notiz</th>
              <th scope="col">Von</th>
            </tr>
          </thead>
          <tbody>
            {pageEntries.map((entry) => (
              <tr key={`${entry.kind}-${entry.id}`}>
                <td className="admin-activity-date">
                  <time dateTime={entry.performedAt}>
                    <span className="admin-activity-date-full">{formatDateTime(entry.performedAt)}</span>
                    <span className="admin-activity-date-compact">
                      <span>{formatWeekday(entry.performedAt)}</span>
                      <span>{formatTime(entry.performedAt)}</span>
                    </span>
                  </time>
                </td>
                <td>
                  <Link
                    to="/admin/trails/$trailId"
                    params={{ trailId: String(entry.trailId) }}
                    className="admin-activity-trail"
                  >
                    <span title={entry.trailName}>{entry.trailName}</span>
                    <span className="hint">{entry.trailAreaName}</span>
                  </Link>
                </td>
                <td>
                  <span className="admin-activity-action">
                    {entry.kind === 'TRAIL_REPORT'
                      ? `Kontrolle · ${entry.condition ? TRAIL_CONDITION_LABEL[entry.condition] : 'Zustand unbekannt'}${
                          entry.workTypes?.length
                            ? ` · ${entry.workTypes.map((type) => CARE_TYPE_LABEL[type]).join(', ')}`
                            : ''
                        }`
                      : entry.type
                        ? CARE_TYPE_LABEL[entry.type]
                        : '—'}
                  </span>
                </td>
                <td>{entry.comment || '—'}</td>
                <td>{entry.performedBy || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <nav className="admin-activity-pagination" aria-label="Seitennavigation für Aktivitäten">
          <button type="button" disabled={pageIndex === 0} onClick={() => setCurrentPage(pageIndex - 1)}>
            Vorherige Seite
          </button>
          <span aria-live="polite">
            Seite {pageIndex + 1} von {pageCount}
          </span>
          <button
            type="button"
            disabled={
              pageIndex === pageCount - 1 || (pageIndex === data.pages.length - 1 && !hasNextPage) || isFetchingNextPage
            }
            onClick={goToNextPage}
          >
            Nächste Seite
          </button>
        </nav>
      )}
    </div>
  )
}
