import { useCallback, useState } from 'react'

type Id = number | string

function readIds(key: string): Set<Id> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return new Set(
      Array.isArray(ids) ? ids.filter((id): id is Id => typeof id === 'number' || typeof id === 'string') : [],
    )
  } catch {
    return new Set()
  }
}

function storeIds(key: string, ids: Set<Id>) {
  try {
    localStorage.setItem(key, JSON.stringify([...ids]))
  } catch {
    // localStorage unavailable, collapsed areas are just not remembered
  }
}

/** Which IDs are collapsed, remembered per device under the given key */
export function useCollapsedAreas(storageKey: string) {
  const [collapsed, setCollapsed] = useState(() => readIds(storageKey))

  const toggle = useCallback(
    (id: Id) => {
      setCollapsed((current) => {
        const next = new Set(current)
        if (!next.delete(id)) {
          next.add(id)
        }
        storeIds(storageKey, next)
        return next
      })
    },
    [storageKey],
  )

  const isCollapsed = useCallback((id: Id) => collapsed.has(id), [collapsed])

  return { isCollapsed, toggle }
}
