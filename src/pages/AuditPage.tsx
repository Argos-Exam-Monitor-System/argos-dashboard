import { useCallback } from 'react'
import { BackLink } from '@/components/molecules/BackToSessions'
import { AuditTrail } from '@/components/organisms/AuditTrail'
import { PageHeading } from '@/components/molecules/PageHeading'
import { env } from '@/config/env'
import { coordinationPath } from '@/routes/dashboard'
import { listSessions } from '@/services/sessions'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity } from '@/services/useSessionAccess'
import './ReportsHistoryCoordination.css'
import './CoordinationPage.css'

const noPeople = new Map<string, string>()

export function AuditPage() {
  const {
    teacher: { id, name },
  } = useDashboardIdentity()
  const loadPeople = useCallback(
    async (signal: AbortSignal) => {
      const page = await listSessions({ id, name }, true, {}, 0, 50, signal)
      return new Map(page.items.map(({ teacher }) => [teacher.id, teacher.name]))
    },
    [id, name],
  )
  const people = useResource(loadPeople)

  return (
    <>
      <PageHeading
        title="Trilha de auditoria"
        subtitle="Consulte as ações registradas nas sessões da instituição."
      />
      <div className="container coord-audit-page">
        <BackLink to={coordinationPath} label="Voltar para Coordenação" />
        {env.mockResources && <p className="t17-muted">Demonstração com dados fictícios.</p>}
        <AuditTrail people={people.status === 'ready' ? people.data : noPeople} />
      </div>
    </>
  )
}
