import { useCallback, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import argosEye from '@/assets/argos-login-icon.svg'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { ResourceError } from '@/components/molecules/ResourceError'
import { SessionHeading } from '@/components/molecules/SessionHeading'
import { SessionReports } from '@/components/organisms/SessionReports'
import { env } from '@/config/env'
import { sessionUuid } from '@/features/live/api'
import { LiveError } from '@/features/live/model'
import { makeMockServer } from '@/features/live/mock'
import {
  getSessionDetails,
  findMockSession,
  listSessions,
  type AssessmentSession,
} from '@/services/sessions'
import { reportError } from '@/services/reports'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity } from '@/services/useSessionAccess'
import './ReportsHistoryCoordination.css'
import './ReportsPage.css'
export function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const selected = params.get('sessao') ?? ''
  const {
    teacher: { id, name },
    coordinator,
  } = useDashboardIdentity()
  const load = useCallback(
    async (signal: AbortSignal) => {
      const sessions = new Map<string, AssessmentSession>()
      let page = 0
      let totalPages = 1
      while (page < totalPages) {
        const result = await listSessions({ id, name }, coordinator, {}, page, 200, signal)
        for (const item of result.items) sessions.set(item.id, item)
        totalPages = result.total_pages
        page += 1
      }
      return [...sessions.values()]
    },
    [id, name, coordinator],
  )
  const listing = useResource(load)
  const items = listing.status === 'ready' ? listing.data : []

  const picker = (
    <div className="reports-picker">
      <label className="reports-field">
        Sessão
        <select
          className="project-select"
          value={selected}
          onChange={(event) => setParams(event.target.value ? { sessao: event.target.value } : {})}
        >
          <option value="">Selecione uma sessão</option>
          {selected && !items.some(({ id }) => id === selected) && (
            <option value={selected}>Sessão selecionada</option>
          )}
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      <div className="reports-picker-feedback">
        {listing.status === 'loading' && (
          <EstadoConsulta estado="carregando" mensagem="Carregando sessões…" />
        )}
        {listing.status === 'error' && (
          <ResourceError
            message={reportError(listing.error, 'Não foi possível carregar as sessões.')}
            retry={listing.reload}
          />
        )}
        {listing.status === 'ready' && items.length === 0 && (
          <EstadoConsulta estado="vazio" mensagem="Nenhuma sessão disponível." />
        )}
      </div>
    </div>
  )
  return selected ? (
    <ReportContext key={selected} id={selected} picker={picker} />
  ) : (
    <ReportsLayout picker={picker} />
  )
}

function ReportContext({ id, picker }: { id: string; picker: ReactNode }) {
  const {
    teacher: { id: teacherId, name },
    coordinator,
  } = useDashboardIdentity()
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (env.mockResources) {
        const assessment = findMockSession(id, { id: teacherId, name }, coordinator)
        if (!assessment) throw new LiveError(404, 'Sessão não encontrada.')
        const { participations } = await makeMockServer().source(['professor'], true).load(signal)
        return { assessment, participations }
      }
      if (!sessionUuid.test(id)) throw new LiveError(404, 'Sessão não encontrada.')
      return getSessionDetails(id, signal)
    },
    [id, teacherId, name, coordinator],
  )
  const detail = useResource(load)
  if (detail.status === 'loading')
    return (
      <ReportsLayout
        picker={picker}
        list={<EstadoConsulta estado="carregando" mensagem="Carregando sessão…" />}
      />
    )
  if (detail.status === 'error')
    return (
      <ReportsLayout
        picker={picker}
        list={
          <ResourceError
            message={reportError(detail.error, 'Não foi possível carregar a sessão.')}
            retry={detail.reload}
          />
        }
      />
    )
  const { assessment, participations } = detail.data
  return (
    <SessionReports
      id={id}
      participations={participations}
      renderLayout={(request, list) => (
        <ReportsLayout
          assessment={assessment}
          participantCount={participations.length}
          picker={picker}
          request={request}
          list={list}
        />
      )}
    />
  )
}

function ReportsLayout({
  assessment,
  participantCount = 0,
  picker,
  request,
  list,
}: {
  assessment?: AssessmentSession
  participantCount?: number
  picker: ReactNode
  request?: ReactNode
  list?: ReactNode
}) {
  return (
    <>
      <SessionHeading
        pageTitle="Relatórios"
        assessment={assessment}
        participantCount={participantCount}
        subtitle={
          !assessment
            ? 'Selecione uma sessão para gerar PDFs e acompanhar seus pedidos.'
            : undefined
        }
      >
        <div className="reports-controls">
          {picker}
          {request}
        </div>
      </SessionHeading>
      <div className="container reports-content">
        <div className="reports-list">
          {list ?? (
            <section className="report-orders-panel" aria-label="Pedidos de relatório">
              <div className="t17-section-heading t30-toolbar">
                <h2>Pedidos de relatório</h2>
              </div>
              <EstadoConsulta
                estado="vazio"
                mensagem="Selecione uma sessão para consultar os pedidos."
              />
            </section>
          )}
        </div>
        <aside className="reports-help" aria-labelledby="reports-help-title">
          <img src={argosEye} alt="" width={48} height={48} />
          <h2 id="reports-help-title">O que vai no relatório</h2>
          <ul>
            <li>Sessão, horários e participantes no PDF geral</li>
            <li>Alertas e capturas de tela, quando disponíveis</li>
            <li>Eventos em ordem e computadores usados no PDF individual</li>
          </ul>
          <p>
            A geração roda em segundo plano. Você pode continuar usando o painel e acompanhar o
            status nesta tela.
          </p>
        </aside>
        {env.mockResources && (
          <p className="reports-demo">Sessões e pedidos são dados de demonstração.</p>
        )}
      </div>
    </>
  )
}
