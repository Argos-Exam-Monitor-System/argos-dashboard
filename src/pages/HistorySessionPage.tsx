import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { BackToSessions } from '@/components/molecules/BackToSessions'
import { PageHeading } from '@/components/molecules/PageHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { LiveActivity } from '@/components/organisms/LiveActivity'
import { ParticipationList } from '@/components/organisms/ParticipationList'
import { SessionReports } from '@/components/organisms/SessionReports'
import { env } from '@/config/env'
import { apiLiveSource, sessionUuid } from '@/features/live/api'
import { makeMockServer } from '@/features/live/mock'
import { LiveError, type LiveEvent, type ParticipantExit } from '@/features/live/model'
import { reportSessionPath } from '@/routes/dashboard'
import { reportError } from '@/services/reports'
import { findMockSession } from '@/services/sessions'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity, useSessionAccess } from '@/services/useSessionAccess'
import './LiveSessionPage.css'
import './ReportsHistoryCoordination.css'

const noExits = new Map<string, ParticipantExit>()
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function HistorySessionPage() {
  const { id = '' } = useParams()
  return <HistorySession key={id} id={id} />
}

function HistorySession({ id }: { id: string }) {
  const {
    teacher: { id: teacherId, name },
    coordinator,
  } = useDashboardIdentity()
  const source = useMemo(
    () => (env.mockResources ? makeMockServer().source(['professor'], true) : apiLiveSource(id)),
    [id],
  )
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (env.mockResources) {
        const assessment = findMockSession(id, { id: teacherId, name }, coordinator)
        if (!assessment) throw new LiveError(404, 'Sessão não encontrada.')
        return { ...(await source.load(signal)), session: assessment }
      }
      if (!sessionUuid.test(id)) throw new LiveError(404, 'Sessão não encontrada.')
      return source.load(signal)
    },
    [id, teacherId, name, coordinator, source],
  )
  const resource = useResource(load)
  const snapshot = resource.status === 'ready' ? resource.data : undefined
  const access = useSessionAccess(snapshot?.session)
  const [reviewed, setReviewed] = useState<Map<string, LiveEvent>>(new Map())
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [now] = useState(Date.now)
  const lifetime = useRef<AbortController>(null)
  const inFlight = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])

  const canReview = access.owns
  async function review(eventId: string) {
    const signal = lifetime.current?.signal
    if (
      !canReview ||
      snapshot?.session.status !== 'finished' ||
      !signal ||
      signal.aborted ||
      inFlight.current
    )
      return
    inFlight.current = true
    setBusy(true)
    setFailure('')
    try {
      const result = await source.action({ kind: 'review', eventId }, signal)
      if (!signal.aborted && 'classification' in result)
        setReviewed((previous) => new Map(previous).set(eventId, result))
    } catch (error) {
      if (!signal.aborted)
        setFailure(reportError(error, 'Não foi possível marcar o alerta como analisado.'))
    } finally {
      inFlight.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  return (
    <>
      <PageHeading title="Histórico da sessão" />
      <div className="container sessions-content t30-content">
        <BackToSessions />
        {env.mockResources && <p className="t17-muted">Demonstração com dados fictícios.</p>}
        {resource.status === 'loading' && (
          <EstadoConsulta estado="carregando" mensagem="Carregando histórico…" />
        )}
        {resource.status === 'error' && (
          <ResourceError
            retry={resource.reload}
            message={reportError(resource.error, 'Não foi possível carregar o histórico.')}
          />
        )}
        {snapshot &&
          (snapshot.session.status === 'finished' ? (
            <>
              <header className="t30-session">
                <h2>{snapshot.session.title}</h2>
                <p>
                  {snapshot.session.class_group} · {snapshot.session.teacher.name}
                </p>
                <p>
                  Criada em {date.format(new Date(snapshot.session.created_at))}
                  {snapshot.session.started_at &&
                    ` · Iniciada em ${date.format(new Date(snapshot.session.started_at))}`}
                  {snapshot.session.ended_at &&
                    ` · Finalizada em ${date.format(new Date(snapshot.session.ended_at))}`}
                </p>
              </header>
              {failure && <p role="alert">{failure}</p>}
              <LiveActivity
                snapshot={{
                  ...snapshot,
                  events: snapshot.events.map((event) => reviewed.get(event.id) ?? event),
                }}
                exits={noExits}
                source={source}
                now={now}
                canReview={canReview}
                busy={busy}
                review={(eventId) => void review(eventId)}
              />
              <section className="t17-full t30-panel" aria-label="Participações e computadores">
                <h2>Participações e computadores</h2>
                <ParticipationList
                  participations={snapshot.participations}
                  canDecide={false}
                  busy={false}
                />
              </section>
              <Link className="workflow-link" to={reportSessionPath(id)}>
                Solicitar relatório desta sessão
              </Link>
              <SessionReports
                id={id}
                participations={snapshot.participations}
                allowRequest={false}
              />
            </>
          ) : (
            <p role="status">O histórico fica disponível quando a sessão é finalizada.</p>
          ))}
      </div>
    </>
  )
}
