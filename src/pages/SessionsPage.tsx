import { Link, useOutletContext } from 'react-router-dom'
import { ActiveSessionCard } from '@/components/molecules/ActiveSessionCard'
import { PageHeading } from '@/components/molecules/PageHeading'
import { NewSessionForm } from '@/components/organisms/NewSessionForm'
import { SessionList } from '@/components/organisms/SessionList'
import { env } from '@/config/env'
import { waitingRoomPreviewPath } from '@/routes/dashboard'
import type { EntryCodeStore } from '@/features/auth/entryCodes'
import type { SessionCreateRequest } from '@/services/sessions'
import { useSessions } from '@/services/useSessions'
import '@/pages/SessionsPage.css'
import '@/pages/SessionWorkflow.css'

export function SessionsPage() {
  const sessions = useSessions()
  const codes = useOutletContext<EntryCodeStore | null>()
  const activeSession =
    sessions.status === 'ready'
      ? sessions.data.items.find((item) => item.status === 'in_progress')
      : undefined

  async function create(request: SessionCreateRequest) {
    const created = await sessions.create(request)
    if (!env.mockResources) {
      codes?.set(created.id, { code: created.code, generated_at: created.code_generated_at })
    }
    return created
  }
  return (
    <>
      <PageHeading
        title="Minhas sessões"
        subtitle="Crie a sessão, mostre o código para a turma e confira cada aluno antes de iniciar."
      >
        {activeSession && <ActiveSessionCard session={activeSession} />}
      </PageHeading>
      <div className="container sessions-content">
        <div className="session-groups">
          <SessionList sessions={sessions} showWaitingRoom={!env.mockResources} />
        </div>
        <NewSessionForm create={create} />
        {env.mockResources && (
          <p className="demo-note">
            Sessões, turmas e presets de demonstração.{' '}
            <Link to={waitingRoomPreviewPath}>Ver sala de espera de demonstração</Link>
          </p>
        )}
      </div>
    </>
  )
}
