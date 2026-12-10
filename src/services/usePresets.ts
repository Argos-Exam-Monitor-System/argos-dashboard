import { useCallback } from 'react'
import { listPresets, type PresetFilters } from '@/services/presets'
import { useResource } from '@/services/useResource'

/** Página de presets; sem argumentos, os 200 primeiros por nome (máximo da API). */
export function usePresets(filters: PresetFilters = {}, page = 0, size = 200) {
  const { q, author, catalog_item_id } = filters
  const load = useCallback(
    (signal: AbortSignal) => listPresets({ q, author, catalog_item_id }, page, size, signal),
    [q, author, catalog_item_id, page, size],
  )
  return useResource(load)
}
