import { useCallback, useState } from 'react'
import { useSessionClaims } from '@/features/auth/session'
import { env } from '@/config/env'
import { http } from '@/services/http/cliente'
import {
  createMockSession,
  listMockSessions,
  sessionsEndpoint,
  type PageSession,
  type SessionCreated,
  type SessionCreateRequest,
} from '@/services/sessions'
import { useResource } from '@/services/useResource'

const size = 10

export function useSessions() {
  const [page, setPage] = useState(0)
  const claims = useSessionClaims()
  const id = claims?.sub
  const name: string = claims?.name || claims?.preferred_username || 'Conta autenticada'
  const loadPage = useCallback(
    async (signal: AbortSignal) => {
      if (env.mockResources) {
        if (!id) throw new Error('Identidade ausente.')
        return listMockSessions({ id, name }, page, size)
      }
      return (await http.get<PageSession>(sessionsEndpoint, { params: { page, size }, signal }))
        .data
    },
    [id, name, page],
  )
  const result = useResource(loadPage)

  async function create(request: SessionCreateRequest) {
    let created: SessionCreated
    if (env.mockResources) {
      if (!id) throw new Error('Identidade ausente.')
      created = createMockSession({ id, name }, request)
    } else {
      created = (await http.post<SessionCreated>(sessionsEndpoint, request)).data
    }
    setPage(0)
    result.reload()
    return created
  }
  return { ...result, setPage, create }
}
