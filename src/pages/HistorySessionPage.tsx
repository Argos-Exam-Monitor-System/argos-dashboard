import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { BackToSessions } from '@/components/molecules/BackToSessions'
import { SessionHeading } from '@/components/molecules/SessionHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { LiveActivity } from '@/components/organisms/LiveActivity'
import { ParticipationList } from '@/components/organisms/ParticipationList'
import { SessionReports } from '@/components/organisms/SessionReports'
import { env } from '@/config/env'
import { apiLiveSource, sessionUuid } from '@/features/live/api'
import { LiveError, type LiveEvent, type ParticipantExit } from '@/features/live/model'
import { reportError } from '@/services/reports'
import { findMockSession, findMockSessionServer } from '@/services/sessions'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity, useSessionAccess } from '@/services/useSessionAccess'
import './LiveSessionPage.css'
import './ReportsHistoryCoordination.css'

const noExits = new Map<string, ParticipantExit>()

export function HistorySessionPage() {
  const { id = '' } = useParams()
  return <HistorySession key={id} id={id} />
}

function HistorySession({ id }: { id: string }) {
  const {
    teacher: { id: teacherId, name },
    coordinator,
    roles,
  } = useDashboardIdentity()
  const teacher = { id: teacherId, name }
  const assessment = env.mockResources ? findMockSession(id, teacher, coordinator) : undefined
  const server = assessment && findMockSessionServer(id, teacher, coordinator)
  const mockOwner = assessment?.teacher.id === teacherId
  const source = useMemo(
    () => (env.mockResources ? server?.source(roles, mockOwner) : apiLiveSource(id)),
    [id, mockOwner, roles, server],
  )
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!source || (!env.mockResources && !sessionUuid.test(id)))
        throw new LiveError(404, 'Sessão não encontrada.')
      return source.load(signal)
    },
    [id, source],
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
      !source ||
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

  const finished = snapshot?.session.status === 'finished'
  return (
    <>
      <SessionHeading
        pageTitle="Histórico da sessão"
        assessment={finished ? snapshot.session : undefined}
        participantCount={snapshot?.participations.length}
        subtitle={finished ? 'Histórico da sessão' : undefined}
        showDates
      />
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
          source &&
          (snapshot.session.status === 'finished' ? (
            <>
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
              <SessionReports id={id} participations={snapshot.participations} />
            </>
          ) : (
            <p role="status">O histórico fica disponível quando a sessão é finalizada.</p>
          ))}
      </div>
    </>
  )
}
