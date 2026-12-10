import { useQueryClient } from '@tanstack/react-query'

import type { CreateTrailReportDto } from '@plusone/trailcare-api-client'
import { useCreateTrailReport } from '@plusone/trailcare-api-client'

import { useUndo } from '../components/undo-toast'

import { errorMessage } from './api-error'

/** Record a trail condition and optional work together, then refresh all trail data */
export function useRecordTrailReport(trailId: number, trailName: string, onSuccess?: () => void) {
  const queryClient = useQueryClient()
  const { confirmReport, notifyError } = useUndo()

  const mutation = useCreateTrailReport({
    mutation: {
      onSuccess: async (report) => {
        confirmReport(`Kontrollmeldung gespeichert: ${trailName}`, report)
        onSuccess?.()
        await queryClient.invalidateQueries()
      },
      onError: (error) => notifyError(errorMessage(error)),
    },
  })

  return {
    ...mutation,
    report: (data: CreateTrailReportDto) => mutation.mutate({ trailId, data }),
  }
}
