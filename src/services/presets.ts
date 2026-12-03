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
    catalog_item?: {
      id: string
      name: string
      category: 'program' | 'site' | 'extension' | 'general_signal'
    }
    free_item?: { type: 'program' | 'domain_url'; value: string }
  }[]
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
