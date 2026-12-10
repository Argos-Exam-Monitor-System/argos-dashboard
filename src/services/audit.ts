import { env } from '@/config/env'
import { http } from '@/services/http/cliente'

export interface AuditEntry {
  id: string
  action: string
  entity: string
  entity_id?: string
  session_id?: string
  session_title?: string
  user_id?: string
  user_name?: string
  user_registration?: string
  occurred_at: string
  details?: Record<string, unknown>
}

export interface AuditFilters {
  session_id?: string
  user_id?: string
  session_title?: string
  user_name?: string
  action?: string
  from?: string
  to?: string
}

interface AuditPage {
  items: AuditEntry[]
  page: number
  size: number
  total_items: number
  total_pages: number
}

const demoEntries = [
  {
    id: 'demo-audit',
    action: 'report.requested',
    entity: 'report',
    entity_id: 'd0000000-0000-4000-8000-000000000003',
    user_id: 'd0000000-0000-4000-8000-000000000001',
    session_id: 'd0000000-0000-4000-8000-000000000002',
    session_title: 'Prova 2 · Redes I',
    user_name: 'Docente de demonstração',
    occurred_at: '2026-12-01T13:00:00Z',
    details: { type: 'general' },
  },
] satisfies (AuditEntry & { session_title: string; user_name: string })[]

export async function listAudit(
  filters: AuditFilters,
  page: number,
  signal: AbortSignal,
  size = 20,
) {
  if (!env.mockResources) {
    return (
      await http.get<AuditPage>('/api/v1/audit', { params: { ...filters, page, size }, signal })
    ).data
  }
  const items = demoEntries.filter(
    (entry) =>
      (!filters.session_id || entry.session_id === filters.session_id) &&
      (!filters.user_id || entry.user_id === filters.user_id) &&
      (!filters.session_title ||
        entry.session_title.toLowerCase().includes(filters.session_title.toLowerCase())) &&
      (!filters.user_name ||
        entry.user_name.toLowerCase().includes(filters.user_name.toLowerCase())) &&
      (!filters.action || entry.action === filters.action) &&
      (!filters.from || Date.parse(entry.occurred_at) >= Date.parse(filters.from)) &&
      (!filters.to || Date.parse(entry.occurred_at) <= Date.parse(filters.to)),
  )
  return {
    items: items.slice(page * size, (page + 1) * size),
    page,
    size,
    total_items: items.length,
    total_pages: Math.ceil(items.length / size),
  }
}
