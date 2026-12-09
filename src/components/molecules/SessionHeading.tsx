import type { ReactNode } from 'react'
import type { AssessmentSession } from '@/services/sessions'
import '@/pages/SessionHeading.css'

const clock = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' })
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const statuses = {
  created: 'Sessão criada',
  in_progress: 'Sessão em andamento',
  finished: 'Sessão finalizada',
}

export function SessionHeading({
  pageTitle,
  assessment,
  participantCount = 0,
  subtitle,
  showDates = false,
  children,
}: {
  pageTitle: string
  assessment?: AssessmentSession
  participantCount?: number
  subtitle?: string
  showDates?: boolean
  children?: ReactNode
}) {
  const finished = assessment?.status === 'finished'
  const statusTime = finished
    ? assessment.ended_at
    : assessment?.status === 'in_progress'
      ? assessment.started_at
      : undefined
  const dates = [
    ['Criação', assessment?.created_at],
    ['Início', assessment?.started_at],
    ['Término', assessment?.ended_at],
  ] as const

  return (
    <header className="page-heading">
      <title>{pageTitle} | ARGOS Dashboard</title>
      <div className="container session-heading-inner">
        <div className="session-heading-context">
          {assessment && (
            <p className="session-heading-caption">
              <span className={finished ? undefined : 'session-heading-status'}>
                {statuses[assessment.status]}
                {statusTime && (
                  <>
                    {' '}
                    {finished ? 'às' : 'desde'}{' '}
                    <time dateTime={statusTime}>{clock.format(new Date(statusTime))}</time>
                  </>
                )}
              </span>
            </p>
          )}
          <h1 className="session-heading-title">{assessment?.title ?? pageTitle}</h1>
          {subtitle && <p className="page-heading-subtitle">{subtitle}</p>}
          {assessment && (
            <dl className="session-heading-meta">
              <div>
                <dt>Participantes</dt>
                <dd>{participantCount}</dd>
              </div>
              <div>
                <dt>Turma</dt>
                <dd>{assessment.class_group}</dd>
              </div>
              <div>
                <dt>Professor responsável</dt>
                <dd>{assessment.teacher.name}</dd>
              </div>
              {showDates &&
                dates.map(
                  ([label, value]) =>
                    value && (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>
                          <time dateTime={value}>{dateTime.format(new Date(value))}</time>
                        </dd>
                      </div>
                    ),
                )}
            </dl>
          )}
        </div>
        {children}
      </div>
    </header>
  )
}
