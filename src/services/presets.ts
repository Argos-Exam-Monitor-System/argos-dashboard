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
  items: {
    id: string
    catalog_item?: CatalogItemRef
    free_item?: FreeItem
  }[]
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
    items: [
      {
        id: 'a0b1c2d3-e4f5-4a6b-8c7d-9e0f1a2b3c4d',
        free_item: { type: 'domain_url', value: 'ia.exemplo.invalid' },
      },
    ],
  },
]
