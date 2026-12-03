import { env } from '@/config/env'
import { http } from '@/services/http/cliente'
import { presetFixtures, type Preset } from '@/services/presets'
import { useResource } from '@/services/useResource'

async function loadPresets(signal: AbortSignal) {
  if (env.mockResources) return presetFixtures
  return (await http.get<Preset[]>('/api/v1/presets', { signal })).data
}

export function usePresets() {
  return useResource(loadPresets)
}
