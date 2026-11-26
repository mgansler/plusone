import { useCallback, useState } from 'react'

function readFavoriteIds(key: string): Set<number> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return new Set(
      Array.isArray(ids)
        ? ids.filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
        : [],
    )
  } catch {
    return new Set()
  }
}

function storeFavoriteIds(key: string, ids: Set<number>) {
  try {
    if (ids.size === 0) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, JSON.stringify([...ids]))
    }
  } catch {
    // localStorage unavailable, favorites are just not remembered
  }
}

/** Favorite trails remembered per device under the given key */
export function useFavoriteTrails(storageKey: string) {
  const [favoriteIds, setFavoriteIds] = useState(() => readFavoriteIds(storageKey))

  const toggle = useCallback(
    (trailId: number) => {
      setFavoriteIds((current) => {
        const next = new Set(current)
        if (next.has(trailId)) {
          next.delete(trailId)
        } else {
          next.add(trailId)
        }
        storeFavoriteIds(storageKey, next)
        return next
      })
    },
    [storageKey],
  )

  const isFavorite = useCallback((trailId: number) => favoriteIds.has(trailId), [favoriteIds])

  return { favoriteIds, isFavorite, toggle }
}
