import { useCallback } from 'react'
import { env } from '@/config/env'
import { useSessionClaims } from '@/features/auth/session'
import { getOwnTeacherId, type AssessmentSession } from '@/services/sessions'
import { useResource } from '@/services/useResource'

const noRoles: string[] = []

export function useDashboardIdentity() {
  const claims = useSessionClaims()
  const roles = claims?.realm_access?.roles ?? noRoles
  return {
    roles,
    teacher: { id: claims?.sub ?? 'demo-local', name: claims?.name ?? 'Conta autenticada' },
    coordinator: roles.includes('coordenador'),
  }
}

export function useSessionAccess(assessment?: AssessmentSession) {
  const { teacher } = useDashboardIdentity()
  const teacherId = env.mockResources ? teacher.id : undefined
  const owner = assessment?.teacher.id
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!owner) return false
      return owner === (teacherId ?? (await getOwnTeacherId(signal)))
    },
    [owner, teacherId],
  )
  const access = useResource(load)
  const owns = access.status === 'ready' && access.data
  return { owns }
}
