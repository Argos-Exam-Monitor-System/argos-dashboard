import { PageHeading } from '@/components/molecules/PageHeading'
import { NewSessionForm } from '@/components/organisms/NewSessionForm'
import { SessionList } from '@/components/organisms/SessionList'
import { env } from '@/config/env'
import { useSessions } from '@/services/useSessions'
import '@/pages/SessionsPage.css'

export function SessionsPage() {
  const sessions = useSessions()
  return (
    <>
      <PageHeading
        title="Minhas sessões"
        subtitle="Crie a sessão, mostre o código para a turma e confira cada aluno antes de iniciar."
      />
      <div className="container sessions-content">
        <div className="session-groups">
          <SessionList sessions={sessions} />
        </div>
        <NewSessionForm create={sessions.create} />
        {env.mockResources && (
          <p className="demo-note">Sessões, turmas e presets de demonstração.</p>
        )}
      </div>
    </>
  )
}
