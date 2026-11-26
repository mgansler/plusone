import { act, renderHook } from '@testing-library/react'

import { useFavoriteTrails } from './use-favorite-trails'

describe('useFavoriteTrails', () => {
  const storageKey = 'test-favorite-trails'

  beforeEach(() => {
    localStorage.clear()
  })

  it('loads favorite trail IDs from localStorage', () => {
    localStorage.setItem(storageKey, '[1,3]')

    const { result } = renderHook(() => useFavoriteTrails(storageKey))

    expect(result.current.isFavorite(1)).toBe(true)
    expect(result.current.isFavorite(2)).toBe(false)
    expect(result.current.isFavorite(3)).toBe(true)
  })

  it('ignores malformed and invalid stored IDs', () => {
    localStorage.setItem(storageKey, '[1,"2",-3,null]')

    const { result } = renderHook(() => useFavoriteTrails(storageKey))

    expect(result.current.isFavorite(1)).toBe(true)
    expect(result.current.isFavorite(2)).toBe(false)
    expect(result.current.favoriteIds.size).toBe(1)
  })

  it('toggles favorites and removes the storage key when the last one is removed', () => {
    const { result } = renderHook(() => useFavoriteTrails(storageKey))

    act(() => result.current.toggle(1))
    expect(result.current.isFavorite(1)).toBe(true)
    expect(localStorage.getItem(storageKey)).toBe('[1]')

    act(() => result.current.toggle(1))
    expect(result.current.isFavorite(1)).toBe(false)
    expect(localStorage.getItem(storageKey)).toBeNull()
  })
})
