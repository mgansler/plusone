import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import {
  deleteAllActivities,
  deleteAllRoutes,
  getListAllActivitiesQueryKey,
  getListRoutesQueryKey,
} from '@plusone/gpx-toolbox-api-client'

import { useAuth } from '../lib/auth-context'

import { ConfirmDialog } from './ConfirmDialog'
import { StravaExportImportModal } from './StravaExportImportModal'

type DeleteTarget = 'activities' | 'routes'

/** The account of the logged-in user */
export function SettingsView() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [showImportModal, setShowImportModal] = useState(false)
  const deleteAllMutation = useMutation({
    mutationFn: (target: DeleteTarget) => (target === 'activities' ? deleteAllActivities() : deleteAllRoutes()),
    onSuccess: async () => {
      await queryClient.invalidateQueries()
      setDeleteTarget(null)
    },
  })

  function openDeleteDialog(target: DeleteTarget) {
    deleteAllMutation.reset()
    setDeleteTarget(target)
  }

  function closeDeleteDialog() {
    setDeleteTarget(null)
    deleteAllMutation.reset()
  }

  if (!user) return null

  return (
    <div style={styles.page}>
      <h1 style={styles.title}>{t('settings.title')}</h1>

      <section style={styles.card} aria-labelledby="account-heading">
        <h2 id="account-heading" style={styles.heading}>
          {t('settings.account')}
        </h2>
        <div style={styles.accountRow}>
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt="" style={styles.avatar} referrerPolicy="no-referrer" />
          ) : (
            <span style={{ ...styles.avatar, ...styles.avatarFallback }}>
              {user.name?.charAt(0)?.toUpperCase() ?? 'U'}
            </span>
          )}
          <div>
            <div style={styles.name}>{user.name ?? t('settings.unknown')}</div>
            {user.email && <div style={styles.email}>{user.email}</div>}
          </div>
        </div>
      </section>

      <section style={styles.card} aria-labelledby="import-heading">
        <h2 id="import-heading" style={styles.heading}>
          {t('settings.importData')}
        </h2>
        <p style={styles.description}>{t('settings.importDataDescription')}</p>
        <button type="button" onClick={() => setShowImportModal(true)} style={styles.importButton}>
          {t('settings.stravaExport')}
        </button>
      </section>

      <section style={styles.card} aria-labelledby="data-heading">
        <h2 id="data-heading" style={styles.heading}>
          {t('settings.dataManagement')}
        </h2>
        <p style={styles.warning}>{t('settings.deleteDataWarning')}</p>
        <div style={styles.dangerActions}>
          <button
            type="button"
            onClick={() => openDeleteDialog('activities')}
            disabled={deleteAllMutation.isPending}
            style={styles.dangerButton}
          >
            {t('settings.deleteActivities')}
          </button>
          <button
            type="button"
            onClick={() => openDeleteDialog('routes')}
            disabled={deleteAllMutation.isPending}
            style={styles.dangerButton}
          >
            {t('settings.deleteRoutes')}
          </button>
        </div>
      </section>

      <p style={styles.footer}>
        <a href="/datenschutz" style={styles.footerLink}>
          {t('settings.privacyPolicy')}
        </a>
        {' · '}
        <a href="/impressum" style={styles.footerLink}>
          {t('settings.imprint')}
        </a>
      </p>

      {showImportModal && (
        <StravaExportImportModal
          invalidateQueryKeys={[getListRoutesQueryKey({}), getListAllActivitiesQueryKey()]}
          onClose={() => setShowImportModal(false)}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t(deleteTarget === 'activities' ? 'settings.deleteActivitiesTitle' : 'settings.deleteRoutesTitle')}
          message={t(
            deleteTarget === 'activities' ? 'settings.deleteActivitiesMessage' : 'settings.deleteRoutesMessage',
          )}
          confirmLabel={t(
            deleteTarget === 'activities' ? 'settings.confirmDeleteActivities' : 'settings.confirmDeleteRoutes',
          )}
          danger
          pending={deleteAllMutation.isPending}
          error={deleteAllMutation.isError ? t('settings.deleteError') : undefined}
          onConfirm={() => deleteAllMutation.mutate(deleteTarget)}
          onCancel={closeDeleteDialog}
        />
      )}
    </div>
  )
}

const styles = {
  page: {
    maxWidth: 560,
    margin: '0 auto',
    padding: '2rem 1rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
  },
  title: {
    fontSize: 24,
    fontWeight: 700,
    color: '#1e293b',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: '1.5rem',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  heading: {
    fontSize: 16,
    fontWeight: 600,
    color: '#1e293b',
    margin: '0 0 0.75rem',
  },
  warning: {
    color: '#b91c1c',
    fontSize: 14,
    margin: '0 0 1rem',
  },
  description: {
    color: '#64748b',
    fontSize: 14,
    margin: '0 0 1rem',
  },
  dangerActions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.75rem',
  },
  dangerButton: {
    flex: '1 1 12rem',
    minHeight: 40,
    padding: '0.625rem 0.875rem',
    border: 0,
    borderRadius: 8,
    backgroundColor: '#dc2626',
    color: '#fff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  importButton: {
    width: '100%',
    minHeight: 40,
    padding: '0.625rem 0.875rem',
    border: 0,
    borderRadius: 8,
    backgroundColor: '#2563eb',
    color: '#fff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  accountRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: '50%',
    objectFit: 'cover',
    backgroundColor: '#f1f5f9',
  },
  avatarFallback: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 20,
    fontWeight: 700,
    color: '#64748b',
  },
  name: {
    fontWeight: 600,
    color: '#1e293b',
  },
  email: {
    fontSize: 13,
    color: '#64748b',
  },
  footer: {
    fontSize: 13,
    textAlign: 'center',
  },
  footerLink: {
    color: '#64748b',
  },
} as const
