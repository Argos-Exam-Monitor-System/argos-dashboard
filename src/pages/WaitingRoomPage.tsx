import { isAxiosError } from 'axios'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import type { EntryCodeStore } from '@/features/auth/entryCodes'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { BackToSessions } from '@/components/molecules/BackToSessions'
import { EntryCodeConfirmation } from '@/components/molecules/EntryCodeConfirmation'
import { PageHeading } from '@/components/molecules/PageHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { ParticipationList } from '@/components/organisms/ParticipationList'
import { WaitingRoomHeader } from '@/components/organisms/WaitingRoomHeader'
import { env } from '@/config/env'
import { exampleParticipant } from '@/features/live/mock'
import { errorStatus, LiveError } from '@/features/live/model'
import { liveSessionPath, waitingRoomPreviewPath } from '@/routes/dashboard'
import { http } from '@/services/http/cliente'
import {
  authorizeConnection,
  pendingSwitch,
  switchErrors,
  type Participation,
} from '@/services/participations'
import {
  findMockSession,
  findMockSessionServer,
  getOwnTeacherId,
  sessionsEndpoint,
  type AccessCode,
  type AssessmentSession,
} from '@/services/sessions'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity } from '@/services/useSessionAccess'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

type RoomAction =
  | { name: 'start' | 'end' | 'code' }
  | { name: 'approve' | 'reject'; participation: string }
  | { name: 'authorize'; participation: string; connection: string }

const exampleParticipants = [
  ['Ana Ribeiro', 'pending'],
  ['Caio Martins', 'pending'],
  ['Júlia Nunes', 'pending'],
  ['Pedro Costa', 'approved'],
  ['Rafaela Lima', 'approved'],
  ['Tiago Dias', 'pending'],
  ['Vitor Freitas', 'rejected'],
  ['Larissa Rocha', 'pending'],
] as const

const demoParticipants = exampleParticipants.map<Participation>(([name, status], index) => ({
  ...exampleParticipant,
  id: `participacao-demo-${index}`,
  participant: { id: `aluno-demo-${index}`, name, registration: `DEMO-00${index + 1}` },
  status,
  connections: exampleParticipant.connections.map((connection) => ({
    ...connection,
    id: `conexao-demo-${index}`,
    computer: { id: `maquina-demo-${index}`, hostname: `LAB-DEMO-0${index + 1}` },
    status: status === 'rejected' ? 'closed' : 'online',
  })),
}))

function ParticipationCounts({
  pending,
  approved,
  rejected,
}: {
  pending: number
  approved: number
  rejected: number
}) {
  return (
    <div className="participation-counts" role="group" aria-label="Resumo de participações">
      <span>
        <strong>{pending}</strong> {pending === 1 ? 'pendente' : 'pendentes'}
      </span>
      <span>
        <strong>{approved}</strong> {approved === 1 ? 'aprovado' : 'aprovados'}
      </span>
      <span>
        <strong>{rejected}</strong> {rejected === 1 ? 'recusado' : 'recusados'}
      </span>
    </div>
  )
}

function readFailure(error: unknown) {
  const status = errorStatus(error)
  if (status === 401 || status === 403) return 'Você não tem acesso a esta sala de espera.'
  if (status === 404) return 'Sessão não encontrada.'
  return 'Não foi possível carregar a sala de espera.'
}

export function WaitingRoomPage() {
  const { id } = useParams()
  const [exampleDeadline] = useState(() => new Date(Date.now() + 3_600_000).toISOString())
  if (!id) {
    return (
      <>
        <WaitingRoomHeader
          session={{
            title: 'Prova de demonstração',
            class_group: 'INF-3A',
            status: 'created',
            deadline: exampleDeadline,
            teacher: { id: 'professor-demo', name: 'Professor de demonstração' },
          }}
          code="DEMO24"
        />
        <div className="container sessions-content waiting-room">
          <BackToSessions />
          <section className="t17-full waiting-participants" aria-labelledby="demo-participants">
            <div className="t17-section-heading waiting-participants-heading">
              <div>
                <h2 id="demo-participants">Conferência presencial</h2>
                <p className="t17-muted">
                  Demonstração com dados fictícios. Para decidir pedidos, abra uma sessão criada.
                </p>
              </div>
              <ParticipationCounts pending={5} approved={2} rejected={1} />
            </div>
            <ParticipationList participations={demoParticipants} canDecide busy />
          </section>
        </div>
      </>
    )
  }
  if (uuid.test(id)) return <WaitingRoom key={id} id={id} />

  return (
    <>
      <PageHeading title="Sala de espera" />
      <div className="container sessions-content">
        <p>Sessão não encontrada.</p>
        <BackToSessions />
      </div>
    </>
  )
}

function WaitingRoom({ id }: { id: string }) {
  const sessionCodes = useOutletContext<EntryCodeStore | null>()
  const [code, setCode] = useState(() => sessionCodes?.get(id))
  const endpoint = `${sessionsEndpoint}/${id}`
  const { teacher, coordinator, roles } = useDashboardIdentity()
  const mockSession = env.mockResources ? findMockSession(id, teacher, coordinator) : undefined
  const mockServer = mockSession && findMockSessionServer(id, teacher, coordinator)
  const mockOwner = mockSession?.teacher.id === teacher.id
  const mockRoom = useMemo(() => mockServer?.room(roles, mockOwner), [mockServer, roles, mockOwner])
  const loadSession = useCallback(
    async (signal: AbortSignal) => {
      if (env.mockResources) {
        if (!mockRoom) throw new LiveError(404, 'Sessão não encontrada.')
        const { session } = await mockRoom.load(signal)
        return { session, isOwner: mockOwner }
      }
      const { data } = await http.get<AssessmentSession>(endpoint, { signal })
      const teacherId = await getOwnTeacherId(signal)
      return { session: data, isOwner: data.teacher.id === teacherId }
    },
    [endpoint, mockOwner, mockRoom],
  )
  const loadParticipations = useCallback(
    async (signal: AbortSignal) => {
      if (env.mockResources) {
        if (!mockRoom) throw new LiveError(404, 'Sessão não encontrada.')
        return (await mockRoom.load(signal)).participations
      }
      return (await http.get<Participation[]>(`${endpoint}/participations`, { signal })).data
    },
    [endpoint, mockRoom],
  )
  const details = useResource(loadSession)
  const participations = useResource(loadParticipations)
  const [confirmedSession, setConfirmedSession] = useState<AssessmentSession>()
  const [confirmation, setConfirmation] = useState<'code' | 'end'>()
  const codeConfirmationId = useId()
  const codeTrigger = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)
  const acting = useRef(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')

  const current =
    details.status === 'ready' ? (confirmedSession ?? details.data.session) : undefined
  const active = current && current.status !== 'finished'
  const canConduct = active && details.status === 'ready' && details.data.isOwner
  const entries = participations.status === 'ready' ? participations.data : []
  const mayAuthorize = canConduct && !env.mockResources
  const pendingCount = entries.filter(({ status }) => status === 'pending').length
  const approvedCount = entries.filter(({ status }) => status === 'approved').length
  const rejectedCount = entries.filter(({ status }) => status === 'rejected').length
  const visibleCode =
    canConduct && code && Date.parse(code.generated_at) === Date.parse(current.code_generated_at)
      ? code.code
      : undefined

  function refresh() {
    setConfirmedSession(undefined)
    setConfirmation(undefined)
    setFailure('')
    details.reload()
    participations.reload()
  }

  async function act(action: RoomAction) {
    if (acting.current || !canConduct || !current) return
    if (
      action.name === 'authorize' &&
      (!mayAuthorize ||
        !entries.some(
          (item) => item.id === action.participation && pendingSwitch(item, action.connection),
        ))
    )
      return
    acting.current = true
    setBusy(true)
    setNotice('')
    setFailure('')
    try {
      if (action.name === 'start') {
        const data = mockRoom
          ? mockRoom.start()
          : (await http.post<AssessmentSession>(`${endpoint}/start`)).data
        setConfirmedSession(data)
        setNotice('Sessão iniciada.')
        participations.reload()
      } else if (action.name === 'end') {
        if (current.status !== 'created') return
        const data = mockRoom
          ? mockRoom.end()
          : (await http.post<AssessmentSession>(`${endpoint}/end`)).data
        setConfirmedSession(data)
        sessionCodes?.delete(id)
        setCode(undefined)
        setConfirmation(undefined)
        setNotice('Sessão cancelada.')
        participations.reload()
      } else if (action.name === 'code') {
        const data = mockRoom
          ? mockRoom.code()
          : (await http.post<AccessCode>(`${endpoint}/code`)).data
        sessionCodes?.set(id, data)
        setCode(data)
        setConfirmedSession({ ...current, code_generated_at: data.generated_at })
        setConfirmation(undefined)
        setNotice('Novo código de ingresso gerado.')
      } else if ('participation' in action) {
        const participantPath = `/api/v1/participations/${action.participation}`
        if (action.name === 'authorize') {
          await authorizeConnection(action.participation, action.connection)
          setNotice('Troca de computador autorizada.')
        } else {
          if (mockRoom) mockRoom.decide(action.participation, action.name)
          else await http.post(`${participantPath}/${action.name}`)
          setNotice(action.name === 'approve' ? 'Participação aprovada.' : 'Participação recusada.')
        }
        participations.reload()
      }
    } catch (error) {
      const response = isAxiosError<{ detail?: string }>(error) ? error.response : undefined
      if (action.name === 'authorize' && response && switchErrors[response.status]) {
        if (response.status === 404 || response.status === 409) {
          details.reload()
          participations.reload()
        }
        setFailure(switchErrors[response.status])
        return
      }
      setFailure(
        errorStatus(error) === 409
          ? 'O estado mudou. Atualize a sala de espera e tente novamente.'
          : errorStatus(error) === 403
            ? 'Você não tem autorização para esta ação.'
            : response?.data?.detail || 'Não foi possível concluir a ação. Tente novamente.',
      )
    } finally {
      acting.current = false
      setBusy(false)
    }
  }

  return (
    <>
      {current ? (
        <WaitingRoomHeader
          session={current}
          code={visibleCode}
          codeControls={
            canConduct && (
              <div className="waiting-code-controls">
                <button
                  ref={codeTrigger}
                  type="button"
                  className="t17-secondary"
                  aria-expanded={confirmation === 'code'}
                  aria-controls={codeConfirmationId}
                  disabled={busy || confirmation === 'end'}
                  onClick={() => setConfirmation(confirmation === 'code' ? undefined : 'code')}
                >
                  {visibleCode ? 'Trocar código' : 'Gerar novo código'}
                </button>
                <div id={codeConfirmationId} hidden={confirmation !== 'code'}>
                  <EntryCodeConfirmation
                    confirmLabel={visibleCode ? undefined : 'Confirmar novo código'}
                    busy={busy}
                    onConfirm={() => void act({ name: 'code' })}
                    onCancel={() => {
                      setConfirmation(undefined)
                      setFailure('')
                      codeTrigger.current?.focus()
                    }}
                  />
                </div>
              </div>
            )
          }
        >
          {current.status === 'in_progress' && (
            <div className="t17-actions waiting-controls">
              <Link className="login-action waiting-primary icon-action" to={liveSessionPath(id)}>
                Acompanhar ao vivo
              </Link>
            </div>
          )}
          {canConduct && current.status === 'created' && (
            <>
              <div className="t17-actions waiting-controls">
                <button
                  type="button"
                  className="login-action waiting-primary"
                  disabled={busy || Boolean(confirmation)}
                  onClick={() => void act({ name: 'start' })}
                >
                  {`Iniciar sessão com ${approvedCount} ${approvedCount === 1 ? 'aluno' : 'alunos'}`}
                </button>
                <button
                  type="button"
                  className="t17-secondary waiting-secondary"
                  disabled={busy || Boolean(confirmation)}
                  onClick={() => setConfirmation('end')}
                >
                  Cancelar sessão
                </button>
              </div>
              {confirmation === 'end' ? (
                <div className="waiting-confirmation">
                  <p>Cancelar encerra a sessão e invalida o código de ingresso.</p>
                  <div className="t17-actions">
                    <button
                      type="button"
                      className="t17-secondary waiting-secondary"
                      disabled={busy}
                      onClick={() => setConfirmation(undefined)}
                    >
                      Manter sessão
                    </button>
                    <button
                      type="button"
                      className="t17-secondary t17-danger"
                      disabled={busy}
                      onClick={() => void act({ name: 'end' })}
                    >
                      Confirmar cancelamento
                    </button>
                  </div>
                </div>
              ) : (
                pendingCount > 0 && (
                  <p className="waiting-pending">
                    {pendingCount === 1
                      ? 'Um pedido continuará aguardando aprovação após o início.'
                      : `${pendingCount} pedidos continuarão aguardando aprovação após o início.`}
                  </p>
                )
              )}
            </>
          )}
        </WaitingRoomHeader>
      ) : (
        <PageHeading title="Sala de espera" />
      )}
      <div className="container sessions-content t17-content waiting-room">
        <div className="t17-section-heading t17-full">
          <BackToSessions />
          <button
            type="button"
            className="t17-secondary"
            onClick={refresh}
            disabled={busy || details.status === 'loading'}
          >
            Atualizar sala
          </button>
        </div>
        {details.status === 'loading' && (
          <EstadoConsulta estado="carregando" mensagem="Carregando sessão…" />
        )}
        {details.status === 'error' && (
          <ResourceError message={readFailure(details.error)} retry={refresh} />
        )}
        {notice && (
          <p role="status" className="creation-success t17-full">
            {notice}
          </p>
        )}
        {failure && <EstadoConsulta estado="erro" mensagem={failure} />}
        {current && (
          <section className="t17-full waiting-participants" aria-labelledby="participants-heading">
            <div className="t17-section-heading waiting-participants-heading">
              <div>
                <h2 id="participants-heading">Conferência presencial</h2>
                <p className="t17-muted">Confira o participante e o computador antes de decidir.</p>
              </div>
              <div className="waiting-participants-tools">
                {participations.status === 'ready' && (
                  <ParticipationCounts
                    pending={pendingCount}
                    approved={approvedCount}
                    rejected={rejectedCount}
                  />
                )}
                <button
                  type="button"
                  className="t17-secondary"
                  disabled={busy || participations.status === 'loading'}
                  onClick={participations.reload}
                >
                  Atualizar participantes
                </button>
              </div>
            </div>
            {participations.status === 'loading' && (
              <EstadoConsulta estado="carregando" mensagem="Carregando participações…" />
            )}
            {participations.status === 'error' && (
              <ResourceError
                message="Não foi possível carregar as participações."
                retry={participations.reload}
              />
            )}
            {participations.status === 'ready' &&
              (participations.data.length ? (
                <ParticipationList
                  participations={participations.data}
                  canDecide={Boolean(canConduct)}
                  busy={busy}
                  onDecide={(participation, name) => void act({ name, participation })}
                  onAuthorize={
                    mayAuthorize
                      ? (participation, connection) =>
                          void act({ name: 'authorize', participation, connection })
                      : undefined
                  }
                />
              ) : (
                <div className="t17-actions">
                  <EstadoConsulta estado="vazio" mensagem="Nenhum pedido de ingresso ainda." />
                  <Link className="workflow-link" to={waitingRoomPreviewPath}>
                    Ver exemplo de pedido
                  </Link>
                </div>
              ))}
          </section>
        )}
      </div>
    </>
  )
}
