import { http } from '@/services/http/cliente'
import { demoSessionId } from '@/features/live/model'
import { presetFixtures } from '@/services/presets'

export const sessionsEndpoint = '/api/v1/sessions'

export interface SessionCreateRequest {
  title: string
  class_group: string
  description?: string
  deadline: string
  preset_id: string
}

export interface AssessmentSession extends SessionCreateRequest {
  id: string
  status: 'created' | 'in_progress' | 'finished'
  teacher: { id: string; name: string }
  blacklist_version: number
  code_generated_at: string
  created_at: string
  started_at?: string
  ended_at?: string
  closure_type?: 'teacher' | 'deadline'
}

export interface SessionCreated extends AssessmentSession {
  code: string
}

export interface AccessCode {
  code: string
  generated_at: string
}

export interface PageSession {
  items: AssessmentSession[]
  page: number
  size: number
  total_items: number
  total_pages: number
}

export async function getOwnTeacherId(signal: AbortSignal) {
  const { data } = await http.get<PageSession>(sessionsEndpoint, {
    params: { page: 0, size: 1 },
    signal,
  })
  return data.items[0]?.teacher.id
}

const byOwner = new Map<string, AssessmentSession[]>()

function ownSessions(teacher: AssessmentSession['teacher']) {
  let items = byOwner.get(teacher.id)
  if (!items) {
    const base = {
      teacher,
      blacklist_version: 1,
      preset_id: presetFixtures[0].id,
      created_at: '2026-12-01T12:00:00Z',
      code_generated_at: '2026-12-01T12:00:00Z',
    }
    items = [
      {
        ...base,
        id: crypto.randomUUID(),
        title: 'Prova 2 · Estruturas de Dados',
        class_group: 'INF-3A',
        deadline: '2026-12-18T22:00:00Z',
        status: 'created',
      },
      {
        ...base,
        id: demoSessionId,
        title: 'Prova 2 · Redes I',
        class_group: 'INF-2A',
        deadline: '2026-12-03T17:00:00Z',
        started_at: '2026-12-03T15:00:00Z',
        status: 'in_progress',
      },
      {
        ...base,
        id: crypto.randomUUID(),
        title: 'Recuperação · Redes I',
        class_group: 'INF-2A',
        deadline: '2026-12-02T22:00:00Z',
        started_at: '2026-12-02T20:00:00Z',
        ended_at: '2026-12-02T22:00:00Z',
        closure_type: 'deadline',
        status: 'finished',
      },
    ]
    byOwner.set(teacher.id, items)
  }
  return items
}

export function listMockSessions(
  teacher: AssessmentSession['teacher'],
  page: number,
  size: number,
): PageSession {
  const items = ownSessions(teacher)
  return {
    items: items.slice(page * size, (page + 1) * size),
    page,
    size,
    total_items: items.length,
    total_pages: Math.ceil(items.length / size),
  }
}

export function createMockSession(
  teacher: AssessmentSession['teacher'],
  request: SessionCreateRequest,
): SessionCreated {
  const timestamp = new Date().toISOString()
  const item: AssessmentSession = {
    ...request,
    teacher,
    id: crypto.randomUUID(),
    status: 'created',
    blacklist_version: 1,
    created_at: timestamp,
    code_generated_at: timestamp,
  }
  ownSessions(teacher).unshift(item)
  return { ...item, code: crypto.randomUUID().slice(0, 6).toUpperCase() }
}
