import { Link } from 'react-router-dom'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { sessionPath } from '@/routes/dashboard'

export function BackToSessions() {
  return (
    <Link className="workflow-link" to={sessionPath}>
      <InterfaceIcon name="back" />
      Voltar para Sessões
    </Link>
  )
}
