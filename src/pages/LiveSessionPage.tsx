import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { BackToSessions } from '@/components/molecules/BackToSessions'
import { DeadlineField } from '@/components/molecules/DeadlineField'
import { PageHeading } from '@/components/molecules/PageHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { LiveActivity } from '@/components/organisms/LiveActivity'
import { env } from '@/config/env'
import { useSessionClaims } from '@/features/auth/session'
import { apiLiveSource, sessionUuid } from '@/features/live/api'
import { makeMockServer } from '@/features/live/mock'
import {
  actionError,
  canConduct,
  currentConnection,
  demoSessionId,
  errorStatus,
  isAlert,
  maxSessionDuration,
  type Action,
  type LiveSource,
  type ParticipantExit,
  type Snapshot,
} from '@/features/live/model'
import { watchLive, type ConnectionState } from '@/features/live/watch'
import { waitingRoomPath } from '@/routes/dashboard'
import type { AccessCode } from '@/services/sessions'
import './LiveSessionPage.css'

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const time = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' })
const labels = {
  created: 'Aguardando início',
  in_progress: 'Ao vivo',
  finished: 'Sessão encerrada',
}
const successes = {
  review: 'Alerta marcado como analisado.',
  code: 'Novo código de ingresso gerado.',
  deadline: 'Horário-limite atualizado.',
  end: 'Sessão encerrada.',
}
const roleNone: string[] = []

function localDeadline(deadline: string) {
  const date = new Date(deadline)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function LiveSessionPage() {
  const { id } = useParams()
  const roles = useSessionClaims()?.realm_access?.roles ?? roleNone
  const mock = env.mockResources
  if (!id || (mock ? id !== demoSessionId : !sessionUuid.test(id))) {
    return (
      <>
        <PageHeading title="Sessão ao vivo" />
        <div className="container sessions-content">
          <p>Sessão não encontrada.</p>
          <BackToSessions />
        </div>
      </>
    )
  }
  return <LiveSession key={id} id={id} roles={roles} mock={mock} />
}

function LiveSession({ id, roles, mock }: { id: string; roles: string[]; mock: boolean }) {
  const [server] = useState(() => (mock ? makeMockServer() : undefined))
  const [demoRole, setDemoRole] = useState('authenticated')
  const coordinator = roles.includes('coordenador') || demoRole === 'coordinator'
  const owner = demoRole !== 'other'
  const source = useMemo(
    () =>
      server
        ? server.source(coordinator ? ['coordenador'] : ['professor'], owner)
        : apiLiveSource(id),
    [server, coordinator, owner, id],
  )

  return (
    <>
      {server && (
        <aside className="container live-demo" aria-label="Controles da demonstração">
          <strong>Demonstração com dados sintéticos</strong>
          {!roles.includes('coordenador') && (
            <label>
              Visualizar como{' '}
              <select value={demoRole} onChange={(event) => setDemoRole(event.target.value)}>
                <option value="authenticated">Professor responsável</option>
                <option value="coordinator">Coordenador</option>
                <option value="other">Outro professor</option>
              </select>
            </label>
          )}
          <button type="button" className="t17-secondary" onClick={server.alert}>
            Gerar alerta
          </button>
          <button type="button" className="t17-secondary" onClick={server.disconnect}>
            Simular queda do stream
          </button>
          <button type="button" className="t17-secondary" onClick={server.advanceParticipant}>
            Alterar estado de Lucas
          </button>
        </aside>
      )}
      <LiveContent
        key={demoRole}
        id={id}
        source={source}
        conductor={canConduct(coordinator ? ['coordenador'] : roles, owner)}
        demoCode={server?.code()}
      />
    </>
  )
}

function LiveContent({
  id,
  source,
  conductor,
  demoCode,
}: {
  id: string
  source: LiveSource
  conductor: boolean
  demoCode?: AccessCode
}) {
  const codes = useOutletContext<Map<string, AccessCode> | null>()
  const control = useRef<ReturnType<typeof watchLive>>(null)
  const lifetime = useRef<AbortController>(null)
  const actionPending = useRef(false)
  const audio = useRef<AudioContext>(null)
  const [audible, setAudible] = useState(false)
  const [recent, setRecent] = useState<string>()
  const [view, setView] = useState<{
    snapshot: Snapshot
    exits: ReadonlyMap<string, ParticipantExit>
  }>()
  const [connection, setConnection] = useState<{ state: ConnectionState; error?: unknown }>({
    state: 'loading',
  })
  const [retry, setRetry] = useState(0)
  const [now, setNow] = useState(Date.now)
  const [confirmation, setConfirmation] = useState<'end' | 'code' | 'deadline'>()
  const [code, setCode] = useState(() => demoCode ?? codes?.get(id))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    control.current = watchLive(source, controller.signal, {
      snapshot: (snapshot, exits) => setView({ snapshot, exits }),
      status: (state, error) => setConnection({ state, error }),
      alert: (event) => {
        setRecent(event.id)
        const ctx = audio.current
        if (ctx?.state !== 'running') return
        const tone = ctx.createOscillator()
        const volume = ctx.createGain()
        tone.frequency.value = 740
        volume.gain.value = 0.09
        volume.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28)
        tone.connect(volume).connect(ctx.destination)
        tone.start()
        tone.stop(ctx.currentTime + 0.3)
      },
      codeChanged: (occurredAt) => {
        setCode((current) =>
          current && Date.parse(current.generated_at) >= Date.parse(occurredAt)
            ? current
            : undefined,
        )
        const stored = codes?.get(id)
        if (stored && Date.parse(stored.generated_at) < Date.parse(occurredAt)) codes?.delete(id)
      },
    })
    return () => controller.abort()
  }, [source, retry, codes, id])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(
    () => () => {
      if (audio.current) void audio.current.close()
    },
    [],
  )

  async function enableAudio() {
    try {
      audio.current ??= new AudioContext()
      await audio.current.resume()
      setAudible(audio.current.state === 'running')
    } catch {
      setFailure('O navegador não permitiu habilitar o som.')
    }
  }

  const snapshot = view?.snapshot
  const assessment = snapshot?.session
  const running = assessment?.status === 'in_progress'
  const visibleCode =
    conductor &&
    running &&
    code &&
    Date.parse(code.generated_at) === Date.parse(assessment.code_generated_at)
      ? code.code
      : undefined

  async function act(action: Action) {
    const signal = lifetime.current?.signal
    if (
      !signal ||
      signal.aborted ||
      !conductor ||
      actionPending.current ||
      !assessment ||
      (action.kind !== 'review' && !running)
    )
      return

    actionPending.current = true
    setBusy(true)
    setSuccess('')
    setFailure('')
    try {
      const result = await source.action(action, signal)
      if (signal.aborted) return
      if ('code' in result) {
        codes?.set(id, result)
        setCode(result)
      } else if ('classification' in result) {
        control.current?.updateEvent(result)
      } else if (result.status === 'finished') {
        codes?.delete(id)
        setCode(undefined)
      }
      control.current?.reconcile()
      setConfirmation(undefined)
      setSuccess(successes[action.kind])
    } catch (error) {
      if (!signal.aborted) setFailure(actionError(error) ?? 'Não foi possível concluir a operação.')
    } finally {
      actionPending.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  function submitDeadline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = new Date(String(new FormData(event.currentTarget).get('deadline')))
    const start = Date.parse(assessment?.started_at ?? '')
    if (!Number.isFinite(next.getTime()) || next.getTime() <= Date.now()) {
      setFailure('Informe um horário-limite futuro.')
    } else if (Number.isFinite(start) && next.getTime() > start + maxSessionDuration) {
      setFailure('O horário-limite deve ser de até 4 horas após o início.')
    } else {
      void act({ kind: 'deadline', deadline: next.toISOString() })
    }
  }

  const status = errorStatus(connection.error)
  if (connection.state === 'error' || !snapshot || !assessment || !view) {
    return (
      <>
        <PageHeading title="Sessão ao vivo" />
        <div className="container sessions-content">
          {connection.state === 'error' ? (
            <p role="alert">
              {status === 403
                ? 'Você não tem acesso a esta sessão.'
                : status === 404
                  ? 'Sessão não encontrada.'
                  : 'Sua sessão expirou. Entre novamente.'}
            </p>
          ) : connection.state === 'retrying' ? (
            <ResourceError
              message="Não foi possível carregar a sessão. Tentando novamente…"
              retry={() => setRetry((value) => value + 1)}
            />
          ) : (
            <EstadoConsulta estado="carregando" mensagem="Carregando sessão…" />
          )}
          <BackToSessions />
        </div>
      </>
    )
  }

  const remaining = running
    ? Math.max(0, Math.ceil((Date.parse(assessment.deadline) - now) / 1000))
    : 0
  const countdown = [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
  const alerts = snapshot.events.filter(isAlert)
  const reviewed = alerts.filter((event) => event.reviewed_at).length
  const connected = snapshot.participations.filter(
    (item) => running && item.status === 'approved' && currentConnection(item)?.status === 'online',
  ).length
  const pending = snapshot.events.filter((event) => event.evidence?.status === 'pending').length
  const controlsDisabled = busy || connection.state !== 'live'

  return (
    <>
      <header className="page-heading live-header">
        <title>Sessão ao vivo | ARGOS Dashboard</title>
        <div className="container">
          <div className="live-header-row">
            <div>
              <div className="live-caption">
                <span className="live-caption-status">
                  {running && <span className="live-dot" data-alert="true" />}
                  {labels[assessment.status]}
                </span>
                {assessment.started_at && running && (
                  <span>
                    Desde{' '}
                    <time dateTime={assessment.started_at}>
                      {time.format(new Date(assessment.started_at))}
                    </time>
                  </span>
                )}
              </div>
              <h1>{assessment.title}</h1>
              <dl className="live-session-meta">
                <div>
                  <dt>Turma</dt>
                  <dd>{assessment.class_group}</dd>
                </div>
                <div>
                  <dt>Horário-limite</dt>
                  <dd>
                    <time dateTime={assessment.deadline}>
                      {dateTime.format(new Date(assessment.deadline))}
                    </time>
                  </dd>
                </div>
                {visibleCode && (
                  <div>
                    <dt>Código de ingresso</dt>
                    <dd>
                      <strong className="live-entry-code">{visibleCode}</strong>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <div className="live-header-actions">
              {running && (
                <div className="live-timer">
                  <span>Tempo restante</span>
                  <strong>{countdown}</strong>
                </div>
              )}
              {running && conductor && (
                <button
                  className="t17-secondary"
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() => setConfirmation('end')}
                >
                  Finalizar sessão
                </button>
              )}
            </div>
          </div>
          <dl className="live-metrics">
            <div>
              <dt>Conectados</dt>
              <dd>
                {connected}
                <small> / {snapshot.participations.length}</small>
              </dd>
            </div>
            <div>
              <dt>Alertas abertos</dt>
              <dd>{alerts.length - reviewed}</dd>
            </div>
            <div>
              <dt>Prints aguardando</dt>
              <dd>{pending}</dd>
            </div>
            <div>
              <dt>Analisados</dt>
              <dd>{reviewed}</dd>
            </div>
          </dl>
        </div>
      </header>
      <div className="container live-body">
        <div className="live-toolbar">
          <BackToSessions />
          {assessment.status === 'created' && (
            <Link className="workflow-link" to={waitingRoomPath(id)}>
              Abrir sala de espera
            </Link>
          )}
          <div className="live-controls">
            {running && conductor && (
              <div className="live-session-controls" role="group" aria-label="Ações da sessão">
                <button
                  className="t17-secondary"
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() => setConfirmation('deadline')}
                >
                  Editar horário-limite
                </button>
                <button
                  className="t17-secondary"
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() => setConfirmation('code')}
                >
                  Trocar código
                </button>
              </div>
            )}
            <button
              className="t17-secondary live-audio-control"
              type="button"
              disabled={audible}
              onClick={() => void enableAudio()}
            >
              {audible ? 'Som habilitado' : 'Habilitar som dos alertas'}
            </button>
          </div>
        </div>
        <p role="status" className="live-status">
          {connection.state === 'retrying'
            ? 'Conexão perdida. Reconectando e atualizando o estado da sessão…'
            : connection.state === 'connecting'
              ? 'Conectando ao acompanhamento ao vivo…'
              : 'Acompanhamento conectado.'}
        </p>
        {success && <p role="status">{success}</p>}
        {failure && <p role="alert">{failure}</p>}
        {confirmation && running && conductor && (
          <section className="live-confirm" aria-label="Confirmar ação">
            {confirmation === 'deadline' ? (
              <form onSubmit={submitDeadline}>
                <label htmlFor="live-deadline">Novo horário-limite</label>
                <DeadlineField
                  id="live-deadline"
                  name="deadline"
                  defaultValue={localDeadline(assessment.deadline)}
                />
                <button type="submit" className="login-action" disabled={controlsDisabled}>
                  Salvar horário
                </button>
              </form>
            ) : (
              <>
                <p>
                  {confirmation === 'code'
                    ? 'O código anterior perde a validade assim que o novo for gerado.'
                    : 'Os participantes deixarão de ser monitorados ao finalizar a sessão.'}
                </p>
                <button
                  type="button"
                  className="login-action"
                  disabled={controlsDisabled}
                  onClick={() => void act({ kind: confirmation })}
                >
                  {confirmation === 'code' ? 'Confirmar troca' : 'Confirmar encerramento'}
                </button>
              </>
            )}
            <button
              type="button"
              className="t17-secondary"
              disabled={busy}
              onClick={() => {
                setConfirmation(undefined)
                setFailure('')
              }}
            >
              Cancelar
            </button>
          </section>
        )}
        <LiveActivity
          snapshot={snapshot}
          exits={view.exits}
          source={source}
          now={now}
          recent={recent}
          canReview={conductor}
          busy={controlsDisabled}
          review={(eventId) => void act({ kind: 'review', eventId })}
        />
      </div>
    </>
  )
}
