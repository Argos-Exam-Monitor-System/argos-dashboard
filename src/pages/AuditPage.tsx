import { BackLink } from '@/components/molecules/BackToSessions'
import { AuditTrail } from '@/components/organisms/AuditTrail'
import { PageHeading } from '@/components/molecules/PageHeading'
import { env } from '@/config/env'
import { coordinationPath } from '@/routes/dashboard'
import './ReportsHistoryCoordination.css'
import './CoordinationPage.css'

export function AuditPage() {
  return (
    <>
      <PageHeading
        title="Trilha de auditoria"
        subtitle="Consulte as ações registradas nas sessões da instituição."
      />
      <div className="container coord-audit-page">
        <BackLink to={coordinationPath} label="Voltar para Coordenação" />
        {env.mockResources && <p className="t17-muted">Demonstração com dados fictícios.</p>}
        <AuditTrail />
      </div>
    </>
  )
}
