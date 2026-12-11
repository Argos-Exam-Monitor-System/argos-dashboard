import { http } from '@/services/http/cliente'
import { env } from '@/config/env'
import { demoSessionId } from '@/features/live/model'
import { makeMockServer } from '@/features/live/mock'
import { presetFixtures } from '@/services/presets'
import type { Participation } from '@/services/participations'

export const sessionsEndpoint = '/api/v1/sessions'

export function deadlineFromLocalTime(time: string, now: number) {
  if (!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time)) return new Date(NaN)
  const deadline = new Date(now)
  const [hours, minutes] = time.split(':').map(Number)
  deadline.setHours(hours, minutes, 0, 0)
  return deadline
}

export async function getSessionDetails(id: string, signal: AbortSignal) {
  const endpoint = `${sessionsEndpoint}/${encodeURIComponent(id)}`
  const [{ data: assessment }, { data: participations }] = await Promise.all([
    http.get<AssessmentSession>(endpoint, { signal }),
    http.get<Participation[]>(`${endpoint}/participations`, { signal }),
  ])
  return { assessment, participations }
}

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

export interface SessionFilters {
  teacher_id?: string
  teacher_name?: string
  class_group?: string
  from?: string
  to?: string
  status?: AssessmentSession['status']
}

export async function listSessions(
  teacher: AssessmentSession['teacher'],
  institutional: boolean,
  filters: SessionFilters,
  page: number,
  size: number,
  signal: AbortSignal,
): Promise<PageSession> {
  const { teacher_name, ...apiFilters } = filters
  const teacherName = teacher_name?.trim().toLocaleLowerCase('pt-BR')
  const matchesTeacherName = ({ teacher }: AssessmentSession) =>
    !teacherName || teacher.name.toLocaleLowerCase('pt-BR').includes(teacherName)

  if (!env.mockResources) {
    if (teacherName) {
      const sessions = await listAllSessions(teacher, institutional, apiFilters, signal)
      return paginateSessions(sessions.filter(matchesTeacherName), page, size)
    }
    const path = institutional ? '/api/v1/coordination/sessions' : sessionsEndpoint
    return (await http.get<PageSession>(path, { params: { ...apiFilters, page, size }, signal }))
      .data
  }
  const items = (
    institutional ? [...ownSessions(teacher), ...ownSessions(demoTeacher)] : ownSessions(teacher)
  )
    .filter(
      (item) =>
        (!filters.teacher_id || item.teacher.id === filters.teacher_id) &&
        matchesTeacherName(item) &&
        (!filters.class_group ||
          item.class_group.trim().toLowerCase() === filters.class_group.trim().toLowerCase()) &&
        (!filters.from || Date.parse(item.created_at) >= Date.parse(filters.from)) &&
        (!filters.to || Date.parse(item.created_at) < Date.parse(filters.to)) &&
        (!filters.status || item.status === filters.status),
    )
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id))
  return paginateSessions(items, page, size)
}

export async function listAllSessions(
  teacher: AssessmentSession['teacher'],
  institutional: boolean,
  filters: Omit<SessionFilters, 'teacher_name'>,
  signal: AbortSignal,
): Promise<AssessmentSession[]> {
  const sessions = new Map<string, AssessmentSession>()
  let totalPages = 1
  for (let page = 0; page < totalPages; page += 1) {
    const result = await listSessions(teacher, institutional, filters, page, 200, signal)
    for (const item of result.items) sessions.set(item.id, item)
    totalPages = result.total_pages
  }
  return [...sessions.values()]
}

function paginateSessions(items: AssessmentSession[], page: number, size: number): PageSession {
  return {
    items: items.slice(page * size, (page + 1) * size),
    page,
    size,
    total_items: items.length,
    total_pages: Math.ceil(items.length / size),
  }
}

const demoTeacher = { id: 'd0000000-0000-4000-8000-000000000001', name: 'Docente de demonstração' }

export function findMockSession(
  id: string,
  teacher: AssessmentSession['teacher'],
  institutional: boolean,
) {
  return (
    ownSessions(teacher).find((item) => item.id === id) ??
    (institutional ? ownSessions(demoTeacher).find((item) => item.id === id) : undefined)
  )
}

export async function getOwnTeacherId(signal: AbortSignal) {
  const { data } = await http.get<PageSession>(sessionsEndpoint, {
    params: { page: 0, size: 1 },
    signal,
  })
  return data.items[0]?.teacher.id
}

const byOwner = new Map<string, AssessmentSession[]>()
const mockServers = new WeakMap<AssessmentSession, ReturnType<typeof makeMockServer>>()

function addMockServer(item: AssessmentSession, preview: boolean, code?: AccessCode) {
  let current = item
  const server = makeMockServer({
    session: item,
    code,
    preview,
    update(session) {
      const items = ownSessions(session.teacher)
      items[items.indexOf(current)] = session
      mockServers.set(session, server)
      current = session
    },
  })
  mockServers.set(item, server)
  return server
}

export function findMockSessionServer(
  id: string,
  teacher: AssessmentSession['teacher'],
  institutional: boolean,
) {
  const assessment = findMockSession(id, teacher, institutional)
  if (!assessment) return
  const preview = assessment.status !== 'created'
  return (
    mockServers.get(assessment) ??
    addMockServer(
      assessment,
      preview,
      preview && assessment.status === 'in_progress'
        ? { code: 'DEMO24', generated_at: assessment.code_generated_at }
        : undefined,
    )
  )
}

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
    const now = Date.now()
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
        id: teacher.id === demoTeacher.id ? 'd0000000-0000-4000-8000-000000000002' : demoSessionId,
        title: 'Prova 2 · Redes I',
        class_group: 'INF-2A',
        deadline: new Date(now + 72 * 60_000).toISOString(),
        started_at: new Date(now - 20 * 60_000).toISOString(),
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
  const code = crypto.randomUUID().slice(0, 6).toUpperCase()
  addMockServer(item, false, { code, generated_at: timestamp })
  return { ...item, code }
}
