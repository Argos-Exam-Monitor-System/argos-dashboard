import { useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { ResourceError } from '@/components/molecules/ResourceError'
import { SessionHeading } from '@/components/molecules/SessionHeading'
import { SessionReports } from '@/components/organisms/SessionReports'
import { env } from '@/config/env'
import { sessionUuid } from '@/features/live/api'
import { LiveError } from '@/features/live/model'
import { reportSessionPath } from '@/routes/dashboard'
import {
  getSessionDetails,
  findMockSession,
  findMockSessionServer,
  listAllSessions,
} from '@/services/sessions'
import { reportError } from '@/services/reports'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity } from '@/services/useSessionAccess'
import './ReportsHistoryCoordination.css'
import './ReportsPage.css'

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' })
const teacherNames = new Intl.Collator('pt-BR')

function searchableTitle(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
}

export function ReportsPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [requestTarget, setRequestTarget] = useState<HTMLDivElement | null>(null)
  const [titleQuery, setTitleQuery] = useState('')
  const requestedSession = params.get('sessao') ?? ''
  const {
    teacher: { id, name },
    coordinator,
    roles,
  } = useDashboardIdentity()
  const loadSessions = useCallback(
    (signal: AbortSignal) => listAllSessions({ id, name }, coordinator, {}, signal),
    [id, name, coordinator],
  )
  const listing = useResource(loadSessions)
  const sessions = listing.status === 'ready' ? listing.data : []
  const teachers = new Map(sessions.map(({ teacher }) => [teacher.id, teacher.name]))
  const requestedTeacher = coordinator ? (params.get('professor') ?? '') : ''
  const teacherFilter = teachers.has(requestedTeacher) ? requestedTeacher : ''
  const sessionsByTeacher = teacherFilter
    ? sessions.filter((item) => item.teacher.id === teacherFilter)
    : sessions
  const query = searchableTitle(titleQuery.trim())
  const visibleSessions = query
    ? sessionsByTeacher.filter((item) => searchableTitle(item.title).includes(query))
    : sessionsByTeacher
  const waitingForFilter = requestedTeacher && listing.status === 'loading'
  const matchesFilter =
    !teacherFilter || sessionsByTeacher.some((item) => item.id === requestedSession)
  const selected = !waitingForFilter && matchesFilter ? requestedSession : ''

  function filterByTeacher(teacherId: string) {
    const currentSession = sessions.find((item) => item.id === selected)
    const nextSession = !teacherId || currentSession?.teacher.id === teacherId ? selected : ''
    void navigate(reportSessionPath(nextSession, teacherId))
  }

  const loadDetail = useCallback(
    async (signal: AbortSignal) => {
      if (!selected) return
      if (env.mockResources) {
        const teacher = { id, name }
        const assessment = findMockSession(selected, teacher, coordinator)
        const server = assessment && findMockSessionServer(selected, teacher, coordinator)
        if (!assessment || !server) throw new LiveError(404, 'Sessão não encontrada.')
        const snapshot = await server.source(roles, assessment.teacher.id === id).load(signal)
        return { assessment: snapshot.session, participations: snapshot.participations }
      }
      if (!sessionUuid.test(selected)) throw new LiveError(404, 'Sessão não encontrada.')
      return getSessionDetails(selected, signal)
    },
    [selected, id, name, coordinator, roles],
  )
  const detail = useResource(loadDetail)
  const context = detail.status === 'ready' ? detail.data : undefined

  return (
    <>
      <SessionHeading
        pageTitle="Relatórios"
        assessment={context?.assessment}
        participantCount={context?.participations.length}
      >
        {context && <div className="reports-controls" ref={setRequestTarget} />}
      </SessionHeading>
      <div className="container reports-content">
        <nav className="reports-sessions" aria-labelledby="reports-sessions-title">
          {coordinator && teachers.size > 0 && (
            <div className="t30-filter reports-teacher-filter">
              <label>
                Professor
                <select
                  className="project-select"
                  value={teacherFilter}
                  onChange={(event) => filterByTeacher(event.currentTarget.value)}
                >
                  <option value="">Todos os professores</option>
                  {[...teachers]
                    .sort(([, first], [, second]) => teacherNames.compare(first, second))
                    .map(([teacherId, teacherName]) => (
                      <option key={teacherId} value={teacherId}>
                        {teacherName}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
          <div className="reports-sessions-heading">
            <h2 id="reports-sessions-title">Sessões</h2>
            {selected && (
              <Link className="workflow-link" to={reportSessionPath('', teacherFilter)}>
                Limpar seleção
              </Link>
            )}
          </div>
          <div className="session-field reports-session-search">
            <label htmlFor="reports-session-title">Buscar por título</label>
            <input
              id="reports-session-title"
              type="search"
              value={titleQuery}
              onChange={(event) => setTitleQuery(event.currentTarget.value)}
            />
          </div>
          {listing.status === 'loading' && (
            <EstadoConsulta estado="carregando" mensagem="Carregando sessões…" />
          )}
          {listing.status === 'error' && (
            <ResourceError
              message={reportError(listing.error, 'Não foi possível carregar as sessões.')}
              retry={listing.reload}
            />
          )}
          {listing.status === 'ready' &&
            (visibleSessions.length ? (
              <ul className="reports-session-list">
                {visibleSessions.map((item) => (
                  <li key={item.id}>
                    <Link
                      className="reports-session-link"
                      to={reportSessionPath(item.id, teacherFilter)}
                      aria-current={item.id === selected ? 'true' : undefined}
                    >
                      <span>{item.title}</span>
                      <small>
                        {item.class_group} ·{' '}
                        <time dateTime={item.created_at}>
                          {date.format(new Date(item.created_at))}
                        </time>
                      </small>
                      {coordinator && item.teacher.name && <small>{item.teacher.name}</small>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EstadoConsulta
                estado="vazio"
                mensagem={query ? 'Nenhuma sessão com esse título.' : 'Nenhuma sessão disponível.'}
              />
            ))}
        </nav>
        <div className="reports-list">
          {context ? (
            <SessionReports
              key={selected}
              id={selected}
              participations={context.participations}
              requestTarget={requestTarget}
            />
          ) : (
            <section className="report-orders-panel" aria-label="Pedidos de relatório">
              <div className="t17-section-heading t30-toolbar">
                <h2>Pedidos de relatório</h2>
              </div>
              {!selected ? (
                <EstadoConsulta
                  estado="vazio"
                  mensagem="Selecione uma sessão para consultar os pedidos."
                />
              ) : detail.status === 'error' ? (
                <ResourceError
                  message={reportError(detail.error, 'Não foi possível carregar a sessão.')}
                  retry={detail.reload}
                />
              ) : (
                <EstadoConsulta estado="carregando" mensagem="Carregando sessão…" />
              )}
            </section>
          )}
        </div>
        {env.mockResources && (
          <p className="reports-demo">Sessões e pedidos são dados de demonstração.</p>
        )}
      </div>
    </>
  )
}
