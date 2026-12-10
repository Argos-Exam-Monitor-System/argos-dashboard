import { env } from '@/config/env'
import { http } from '@/services/http/cliente'

export const presetsEndpoint = '/api/v1/presets'

export interface CatalogItemRef {
  id: string
  name: string
  category: 'program' | 'site' | 'extension' | 'general_signal'
}

export const recognitionLabels = {
  process_names: 'Processos',
  original_names: 'Nomes originais',
  signers: 'Assinantes digitais',
  command_line_contains: 'Trechos da linha de comando',
  window_titles: 'Títulos de janela',
  domains: 'Domínios',
  urls: 'URLs',
  extension_ids: 'IDs de extensão',
}

export interface CatalogItem extends CatalogItemRef {
  rules: Partial<Record<keyof typeof recognitionLabels, string[]>>
}

export interface FreeItem {
  type: 'program' | 'domain_url'
  value: string
}

export interface PresetRequest {
  name: string
  items: ({ catalog_item_id: string } | { free_item: FreeItem })[]
}

export interface Preset {
  id: string
  name: string
  author_type: 'system' | 'teacher'
  author?: { id: string; name: string }
  created_at: string
  updated_at?: string
  origin_preset_id?: string
  /** O usuário da sessão é o autor: edita sem cópia e pode excluir. */
  owned: boolean
  items: {
    id: string
    catalog_item?: CatalogItemRef
    free_item?: FreeItem
  }[]
}

export interface PresetPage {
  items: Preset[]
  page: number
  size: number
  total_items: number
  total_pages: number
}

export interface PresetFilters {
  q?: string
  author?: 'mine' | 'system' | 'others'
  catalog_item_id?: string
}

export const presetNameLength = 150

/** Nome sugerido para a cópia do preset de outro autor: `<usuário> - <original>`. */
export function copyNameFor(userName: string | undefined, originalName: string) {
  const name = `${userName?.trim() || 'Cópia'} - ${originalName}`
  return Array.from(name).slice(0, presetNameLength).join('')
}

/** Mesmo nome sem diferenciar maiúsculas nem os espaços das pontas, como a API compara. */
export function sameName(a: string, b: string) {
  return a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR')
}

export async function listPresets(
  filters: PresetFilters,
  page: number,
  size: number,
  signal: AbortSignal,
): Promise<PresetPage> {
  if (!env.mockResources) {
    return (
      await http.get<PresetPage>(presetsEndpoint, {
        params: { ...filters, page, size },
        signal,
      })
    ).data
  }
  const q = filters.q?.trim().toLocaleLowerCase('pt-BR')
  const items = presetFixtures.filter(
    (preset) =>
      (!q || preset.name.toLocaleLowerCase('pt-BR').includes(q)) &&
      (!filters.author ||
        (filters.author === 'mine'
          ? preset.owned
          : filters.author === 'system'
            ? preset.author_type === 'system'
            : preset.author_type === 'teacher' && !preset.owned)) &&
      (!filters.catalog_item_id ||
        preset.items.some((item) => item.catalog_item?.id === filters.catalog_item_id)),
  )
  return {
    items: items.slice(page * size, (page + 1) * size),
    page,
    size,
    total_items: items.length,
    total_pages: Math.ceil(items.length / size),
  }
}

export async function deletePreset(id: string) {
  await http.delete(`${presetsEndpoint}/${id}`)
}

export async function loadCatalog(signal: AbortSignal) {
  return (await http.get<CatalogItem[]>('/api/v1/catalog', { signal })).data
}

export async function savePreset(request: PresetRequest, original?: Preset) {
  const response = original
    ? await http.put<Preset>(`${presetsEndpoint}/${original.id}`, request)
    : await http.post<Preset>(presetsEndpoint, request)
  return { preset: response.data, copied: Boolean(original) && response.status === 201 }
}

export const presetFixtures: Preset[] = [
  {
    id: '8a9b0c1d-2e3f-4a5b-9c6d-7e8f9a0b1c2d',
    name: 'Programação sem IA',
    author_type: 'system',
    created_at: '2026-12-02T18:00:00Z',
    owned: false,
    items: [
      {
        id: 'a0b1c2d3-e4f5-4a6b-8c7d-9e0f1a2b3c4d',
        free_item: { type: 'domain_url', value: 'ia.exemplo.invalid' },
      },
    ],
  },
]
