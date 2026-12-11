import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import type { EntryCodeStore } from '@/features/auth/entryCodes'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { BackToSessions } from '@/components/molecules/BackToSessions'
import { EntryCodeConfirmation } from '@/components/molecules/EntryCodeConfirmation'
import { PageHeading } from '@/components/molecules/PageHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { SessionField } from '@/components/molecules/SessionField'
import { SessionLink } from '@/components/molecules/SessionLink'
import { TimeField } from '@/components/molecules/TimeField'
import { LiveActivity } from '@/components/organisms/LiveActivity'
import { ParticipationList } from '@/components/organisms/ParticipationList'
import { env } from '@/config/env'
import { apiLiveSource, sessionUuid } from '@/features/live/api'
import {
  actionError,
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
import {
  authorizeConnection,
  decisionErrors,
  pendingSwitch,
  removalErrors,
  switchErrors,
} from '@/services/participations'
import {
  deadlineFromLocalTime,
  findMockSession,
  findMockSessionServer,
  type AccessCode,
} from '@/services/sessions'
import { useDashboardIdentity, useSessionAccess } from '@/services/useSessionAccess'
import './LiveSessionPage.css'
import './SessionHeading.css'
import './SessionWorkflow.css'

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
  authorize: 'Troca de computador autorizada.',
  approve: 'Participação aprovada.',
  reject: 'Participação recusada.',
  remove: 'Aluno retirado da sessão.',
}
const coordinatorRole = ['coordenador']
type LiveAction = Action | { kind: 'authorize'; participationId: string; connectionId: string }

function localDeadlineTime(deadline: string) {
  const date = new Date(deadline)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(11, 16)
}

export function LiveSessionPage() {
  const { id } = useParams()
  const { teacher, coordinator, roles } = useDashboardIdentity()
  const mock = env.mockResources
  const assessment = mock && id ? findMockSession(id, teacher, coordinator) : undefined
  const server = assessment && findMockSessionServer(assessment.id, teacher, coordinator)
  if (!id || (mock ? !assessment || assessment.status === 'created' : !sessionUuid.test(id))) {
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
  return (
    <LiveSession
      key={id}
      id={id}
      roles={roles}
      server={server}
      owns={assessment?.teacher.id === teacher.id}
    />
  )
}

function LiveSession({
  id,
  roles,
  server,
  owns,
}: {
  id: string
  roles: string[]
  server?: ReturnType<typeof findMockSessionServer>
  owns: boolean
}) {
  const [demoRole, setDemoRole] = useState('authenticated')
  const preview = id === demoSessionId
  const mockRoles = preview && demoRole === 'coordinator' ? coordinatorRole : roles
  const owner = owns && (!preview || demoRole === 'authenticated')
  const source = useMemo(
    () => (server ? server.source(mockRoles, owner) : apiLiveSource(id)),
    [server, mockRoles, owner, id],
  )
  const mockConductor = server
    ? owner && (mockRoles.includes('professor') || mockRoles.includes('coordenador'))
    : undefined

  return (
    <>
      {server && (
        <aside className="container live-demo" aria-label="Controles da demonstração">
          <strong>Demonstração com dados sintéticos</strong>
          {preview && !roles.includes('coordenador') && (
            <label>
              Visualizar como{' '}
              <select value={demoRole} onChange={(event) => setDemoRole(event.target.value)}>
                <option value="authenticated">Professor responsável</option>
                <option value="coordinator">Coordenador</option>
                <option value="other">Outro professor</option>
              </select>
            </label>
          )}
          <button type="button" className="t17-secondary" onClick={() => void server.alert()}>
            Gerar alerta
          </button>
          {server.preview && (
            <>
              <button type="button" className="t17-secondary" onClick={server.disconnect}>
                Simular queda do stream
              </button>
              <button type="button" className="t17-secondary" onClick={server.advanceParticipant}>
                Alterar estado de Lucas
              </button>
            </>
          )}
        </aside>
      )}
      <LiveContent
        key={demoRole}
        id={id}
        source={source}
        mockConductor={mockConductor}
        demoCode={server?.code()}
      />
    </>
  )
}

function LiveContent({
  id,
  source,
  mockConductor,
  demoCode,
}: {
  id: string
  source: LiveSource
  mockConductor?: boolean
  demoCode?: AccessCode
}) {
  const codes = useOutletContext<EntryCodeStore | null>()
  const control = useRef<ReturnType<typeof watchLive>>(null)
  const lifetime = useRef<AbortController>(null)
  const actionPending = useRef(false)
  const removalHeading = useRef<HTMLHeadingElement>(null)
  const actionNotice = useRef<HTMLParagraphElement>(null)
  const removalTrigger = useRef<HTMLElement | null>(null)
  const [removalId, setRemovalId] = useState<string>()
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
  const [deadlineError, setDeadlineError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (removalId) removalHeading.current?.focus()
  }, [removalId])

  useEffect(() => {
    if ([successes.approve, successes.reject, successes.remove].includes(success))
      actionNotice.current?.focus()
  }, [success])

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
      const context = audio.current
      audio.current = null
      if (context) void context.close()
    },
    [],
  )

  async function toggleAudio() {
    if (audio.current) {
      const context = audio.current
      audio.current = null
      setAudible(false)
      void context.close().catch(() => undefined)
      return
    }
    let context: AudioContext | undefined
    try {
      context = new AudioContext()
      audio.current = context
      await context.resume()
      if (audio.current !== context) return
      if (context.state !== 'running') throw new Error()
      setAudible(true)
    } catch {
      if (context && audio.current !== context) return
      audio.current = null
      if (context) void context.close().catch(() => undefined)
      if (!lifetime.current?.signal.aborted) setFailure('O navegador não permitiu habilitar o som.')
    }
  }

  const snapshot = view?.snapshot
  const assessment = snapshot?.session
  const access = useSessionAccess(assessment)
  const conductor = mockConductor ?? access.owns
  const canReview = conductor
  const canAuthorize = mockConductor === undefined && conductor
  const running = assessment?.status === 'in_progress'
  const visibleCode =
    conductor &&
    running &&
    code &&
    Date.parse(code.generated_at) === Date.parse(assessment.code_generated_at)
      ? code.code
      : undefined

  async function act(action: LiveAction) {
    const signal = lifetime.current?.signal
    if (
      !signal ||
      signal.aborted ||
      !conductor ||
      actionPending.current ||
      connection.state !== 'live' ||
      !assessment ||
      (action.kind !== 'review' && !running) ||
      (action.kind === 'review' && !canReview) ||
      ((action.kind === 'approve' || action.kind === 'reject') &&
        !snapshot?.participations.some(
          (item) => item.id === action.participationId && item.status === 'pending',
        )) ||
      (action.kind === 'remove' &&
        !snapshot?.participations.some(
          (item) => item.id === action.participationId && item.status === 'approved',
        )) ||
      (action.kind === 'authorize' &&
        (!canAuthorize ||
          !snapshot?.participations.some(
            (item) =>
              item.id === action.participationId && pendingSwitch(item, action.connectionId),
          )))
    )
      return

    actionPending.current = true
    setBusy(true)
    setSuccess('')
    setFailure('')
    try {
      if (action.kind === 'authorize') {
        await authorizeConnection(action.participationId, action.connectionId, signal)
        if (signal.aborted) return
        setView(undefined)
        setRetry((value) => value + 1)
        setSuccess(successes.authorize)
        return
      }
      const result = await source.action(action, signal)
      if (signal.aborted) return
      if ('code' in result) {
        codes?.set(id, result)
        setCode(result)
      } else if ('classification' in result) {
        control.current?.updateEvent(result)
      } else if (!('participant' in result) && result.status === 'finished') {
        codes?.delete(id)
        setCode(undefined)
      }
      control.current?.reconcile()
      if (action.kind === 'remove') setRemovalId(undefined)
      setConfirmation(undefined)
      setSuccess(successes[action.kind])
    } catch (error) {
      if (signal.aborted) return
      const status = errorStatus(error)
      if (
        (action.kind === 'approve' || action.kind === 'reject') &&
        status !== undefined &&
        decisionErrors[status]
      ) {
        setFailure(decisionErrors[status])
        if (status === 404 || status === 409) control.current?.reconcile()
      } else if (action.kind === 'remove' && status !== undefined && removalErrors[status]) {
        setFailure(removalErrors[status])
        if (status === 404 || status === 409) {
          setRemovalId(undefined)
          control.current?.reconcile()
        }
      } else if (action.kind === 'authorize' && status !== undefined && switchErrors[status]) {
        setFailure(switchErrors[status])
        if (status === 404 || status === 409) {
          setView(undefined)
          setRetry((value) => value + 1)
        }
      } else setFailure(actionError(error) ?? 'Não foi possível concluir a operação.')
    } finally {
      actionPending.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  function cancelConfirmation() {
    setConfirmation(undefined)
    setFailure('')
  }

  function submitDeadline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const now = Date.now()
    const form = event.currentTarget
    const time = String(new FormData(form).get('deadline') ?? '').trim()
    const next = deadlineFromLocalTime(time, now)
    const deadline = next.getTime()
    const start = Date.parse(assessment?.started_at ?? '')
    if (!time) {
      setDeadlineError('Informe o horário-limite.')
    } else if (!Number.isFinite(deadline)) {
      setDeadlineError('Informe um horário válido no formato HH:mm.')
    } else if (deadline <= now) {
      setDeadlineError('Informe um horário-limite futuro.')
    } else if (Number.isFinite(start) && deadline > start + maxSessionDuration) {
      setDeadlineError('O horário-limite deve ser de até 4 horas após o início.')
    } else {
      setDeadlineError('')
      void act({ kind: 'deadline', deadline: next.toISOString() })
      return
    }
    const field = form.elements.namedItem('deadline')
    if (field instanceof HTMLElement) field.focus()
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
  const switches = snapshot.participations.filter((item) =>
    item.connections.some((connection) => pendingSwitch(item, connection.id)),
  )
  const requests = snapshot.participations.filter((item) => item.status === 'pending')
  const removalTarget = snapshot.participations.find(
    (item) => item.id === removalId && item.status === 'approved',
  )

  return (
    <>
      <header className="page-heading live-header">
        <div className="container">
          <div className="live-header-row">
            <div>
              <div className="session-heading-caption">
                <span className="session-heading-status">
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
              <h1 className="session-heading-title">{assessment.title}</h1>
              <dl className="session-heading-meta">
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
                {assessment.teacher?.name && (
                  <div>
                    <dt>Professor responsável</dt>
                    <dd>{assessment.teacher.name}</dd>
                  </div>
                )}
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
          {assessment.status === 'finished' && (
            <SessionLink id={id} destination="history" label="Consultar histórico" />
          )}
          {assessment.status !== 'finished' && mockConductor === undefined && (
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
                  onClick={() => {
                    setDeadlineError('')
                    setConfirmation('deadline')
                  }}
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
            {running && (
              <button
                type="button"
                className="t17-secondary icon-action live-audio-control"
                onClick={() => void toggleAudio()}
              >
                <InterfaceIcon name={audible ? 'volume' : 'mute'} />
                {audible ? 'Desabilitar som dos alertas' : 'Habilitar som dos alertas'}
              </button>
            )}
          </div>
        </div>
        {success && (
          <p role="status" ref={actionNotice} tabIndex={-1}>
            {success}
          </p>
        )}
        {failure && <p role="alert">{failure}</p>}
        {removalId && running && conductor && (
          <section className="live-confirm" aria-labelledby="live-removal-heading">
            <h2 id="live-removal-heading" ref={removalHeading} tabIndex={-1}>
              Retirar aluno da sessão?
            </h2>
            <p>
              {removalTarget
                ? `${removalTarget.participant.name} (${removalTarget.participant.registration}) · ${currentConnection(removalTarget)?.computer.hostname ?? 'Computador não informado'}. Todas as conexões serão encerradas. Para voltar, o aluno precisará pedir ingresso e ser aprovado novamente.`
                : 'O estado da participação mudou. Confira os dados atualizados.'}
            </p>
            <div className="t17-actions">
              <button
                type="button"
                className="t17-secondary"
                disabled={busy}
                onClick={() => {
                  setRemovalId(undefined)
                  removalTrigger.current?.focus()
                }}
              >
                Cancelar retirada
              </button>
              {removalTarget && (
                <button
                  type="button"
                  className="t17-secondary t17-danger"
                  disabled={controlsDisabled}
                  onClick={() => void act({ kind: 'remove', participationId: removalTarget.id })}
                >
                  Confirmar retirada
                </button>
              )}
            </div>
          </section>
        )}
        {running && (
          <section className="live-requests" aria-labelledby="live-requests-heading">
            <div className="live-section-heading">
              <div>
                <h2 id="live-requests-heading">Pedidos de ingresso</h2>
                <p className="t17-muted" role="status" aria-live="polite">
                  {requests.length === 0
                    ? 'Nenhum pedido aguardando aprovação.'
                    : `${requests.length} ${requests.length === 1 ? 'pedido aguardando' : 'pedidos aguardando'} aprovação.`}
                </p>
              </div>
              <button
                type="button"
                className="t17-secondary"
                disabled={controlsDisabled}
                onClick={() => control.current?.reconcile()}
              >
                Atualizar pedidos
              </button>
            </div>
            {requests.length > 0 && (
              <>
                <p className="t17-muted">
                  {conductor
                    ? 'Confira o participante e o computador antes de aprovar ou recusar.'
                    : 'O professor responsável decide os pedidos de ingresso.'}
                </p>
                <ParticipationList
                  participations={requests}
                  canDecide={conductor}
                  busy={controlsDisabled}
                  onDecide={(participationId, kind) => void act({ kind, participationId })}
                />
              </>
            )}
          </section>
        )}
        {running && switches.length > 0 && (
          <section className="live-confirm" aria-label="Pedidos de troca de computador">
            <h2>Trocas de computador</h2>
            <ParticipationList
              participations={switches}
              canDecide={false}
              busy={controlsDisabled}
              onAuthorize={
                canAuthorize
                  ? (participationId, connectionId) =>
                      void act({ kind: 'authorize', participationId, connectionId })
                  : undefined
              }
            />
          </section>
        )}
        {confirmation && running && conductor && (
          <section className="live-confirm" aria-label="Confirmar ação">
            {confirmation === 'code' ? (
              <EntryCodeConfirmation
                busy={busy}
                disabled={controlsDisabled}
                onConfirm={() => void act({ kind: 'code' })}
                onCancel={cancelConfirmation}
              />
            ) : confirmation === 'deadline' ? (
              <form noValidate onSubmit={submitDeadline}>
                <SessionField name="deadline" label="Novo horário-limite" error={deadlineError}>
                  {(props) => (
                    <TimeField
                      {...props}
                      required
                      disabled={controlsDisabled}
                      defaultValue={localDeadlineTime(assessment.deadline)}
                    />
                  )}
                </SessionField>
                <button type="submit" className="login-action" disabled={controlsDisabled}>
                  Salvar horário
                </button>
              </form>
            ) : (
              <>
                <p>Os participantes deixarão de ser monitorados ao finalizar a sessão.</p>
                <button
                  type="button"
                  className="login-action"
                  disabled={controlsDisabled}
                  onClick={() => void act({ kind: 'end' })}
                >
                  Confirmar encerramento
                </button>
              </>
            )}
            {confirmation !== 'code' && (
              <button
                type="button"
                className="t17-secondary"
                disabled={busy}
                onClick={cancelConfirmation}
              >
                Cancelar
              </button>
            )}
          </section>
        )}
        <LiveActivity
          snapshot={snapshot}
          exits={view.exits}
          source={source}
          now={now}
          recent={recent}
          canReview={canReview}
          busy={controlsDisabled}
          review={(eventId) => void act({ kind: 'review', eventId })}
          onRemove={
            conductor && running
              ? (participationId) => {
                  removalTrigger.current = document.activeElement as HTMLElement | null
                  setFailure('')
                  setSuccess('')
                  setRemovalId(participationId)
                }
              : undefined
          }
        />
        {running && (
          <details className="live-connection">
            <summary>
              <span>Acompanhamento ao vivo</span>
              <span
                className="live-connection-state"
                data-connected={connection.state === 'live'}
                role="status"
              >
                {connection.state === 'live'
                  ? 'Conectado'
                  : connection.state === 'retrying'
                    ? 'Reconectando'
                    : 'Conectando'}
              </span>
              <InterfaceIcon name="down" />
            </summary>
            <p>
              {connection.state === 'live'
                ? 'Os eventos da sessão são atualizados em tempo real.'
                : connection.state === 'retrying'
                  ? 'A conexão foi interrompida. Estamos reconectando e atualizando o estado da sessão.'
                  : 'Aguardando a conexão para receber os eventos da sessão.'}
            </p>
          </details>
        )}
      </div>
    </>
  )
}
