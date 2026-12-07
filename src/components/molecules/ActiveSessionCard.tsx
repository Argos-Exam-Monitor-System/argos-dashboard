import { Link } from 'react-router-dom'
import { liveSessionPath } from '@/routes/dashboard'
import type { AssessmentSession } from '@/services/sessions'

export function ActiveSessionCard({ session }: { session: AssessmentSession }) {
  return (
    <Link className="active-session-card" to={liveSessionPath(session.id)}>
      <img src="/favicon-dark.png" alt="" width={42} height={42} />
      <span className="active-session-summary">
        <small>Acontecendo agora</small>
        <strong>{session.title}</strong>
        <small>Turma {session.class_group}</small>
      </span>
      <span className="active-session-cta">Acompanhar</span>
    </Link>
  )
}
