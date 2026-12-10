import type { ReactNode } from 'react'
import type { AssessmentSession } from '@/services/sessions'
import '@/pages/SessionHeading.css'

const sessionLabels = { created: 'Criada', in_progress: 'Em andamento', finished: 'Finalizada' }
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function WaitingRoomHeader({
  session,
  code,
  codeControls,
  children,
}: {
  session: Pick<
    AssessmentSession,
    'title' | 'class_group' | 'deadline' | 'status' | 'started_at' | 'teacher'
  >
  code?: string
  codeControls?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="page-heading waiting-header">
      <title>Sala de espera | ARGOS Dashboard</title>
      <div className="container page-heading-inner waiting-heading-inner">
        <div className="waiting-overview">
          <p className="waiting-caption">
            Sala de espera · {sessionLabels[session.status]}
            {session.started_at && ` · Início em ${dateTime.format(new Date(session.started_at))}`}
          </p>
          <h1>{session.title}</h1>
          <p className="page-heading-subtitle">
            Turma {session.class_group} · Horário-limite{' '}
            {dateTime.format(new Date(session.deadline))}
          </p>
          {session.teacher?.name && (
            <dl className="session-heading-meta">
              <div>
                <dt>Professor responsável</dt>
                <dd>{session.teacher.name}</dd>
              </div>
            </dl>
          )}
          {children}
        </div>
        {(code || codeControls) && (
          <section className="entry-code" aria-label="Código de ingresso">
            <h2>Código de ingresso</h2>
            {code ? (
              <>
                <strong className="entry-code-value">{code}</strong>
                <p className="entry-code-hint">Válido até encerrar ou gerar outro.</p>
              </>
            ) : (
              <p>Código indisponível nesta visualização.</p>
            )}
            {codeControls}
            <p className="entry-code-hint">O ingresso exige login pelo SUAP.</p>
          </section>
        )}
      </div>
    </header>
  )
}
