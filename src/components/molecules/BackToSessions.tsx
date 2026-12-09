import { Link } from 'react-router-dom'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { sessionPath } from '@/routes/dashboard'

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link className="workflow-link back-link" to={to}>
      <InterfaceIcon name="back" />
      {label}
    </Link>
  )
}

export function BackToSessions() {
  return <BackLink to={sessionPath} label="Voltar para Sessões" />
}
