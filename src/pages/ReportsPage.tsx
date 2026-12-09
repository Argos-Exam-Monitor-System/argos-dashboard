import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { PageHeading } from '@/components/molecules/PageHeading'
import { ResourceError } from '@/components/molecules/ResourceError'
import { ResourcePager } from '@/components/molecules/ResourcePager'
import { SessionReports } from '@/components/organisms/SessionReports'
import { env } from '@/config/env'
import { sessionUuid } from '@/features/live/api'
import { LiveError } from '@/features/live/model'
import { makeMockServer } from '@/features/live/mock'
import { getSessionDetails, findMockSession, listSessions } from '@/services/sessions'
import { reportError } from '@/services/reports'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity } from '@/services/useSessionAccess'
import './ReportsHistoryCoordination.css'

export function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const [page, setPage] = useState(0)
  const selected = params.get('sessao') ?? ''
  const {
    teacher: { id, name },
    coordinator,
  } = useDashboardIdentity()
  const load = useCallback(
    (signal: AbortSignal) => listSessions({ id, name }, coordinator, {}, page, 20, signal),
    [id, name, coordinator, page],
  )
  const listing = useResource(load)
  const items = listing.status === 'ready' ? listing.data.items : []

  return (
    <>
      <PageHeading title="Relatórios" />
      <div className="container sessions-content t30-content">
        {env.mockResources && <p className="t17-muted">Demonstração com dados fictícios.</p>}
        <section className="t17-full t30-panel" aria-label="Selecionar sessão">
          <label className="t30-session-selector">
            Sessão
            <select
              value={selected}
              onChange={(event) =>
                setParams(event.target.value ? { sessao: event.target.value } : {})
              }
            >
              <option value="">Selecione uma sessão</option>
              {selected && !items.some(({ id }) => id === selected) && (
                <option value={selected}>Sessão selecionada</option>
              )}
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {item.class_group}
                </option>
              ))}
            </select>
          </label>
          {listing.status === 'loading' && (
            <EstadoConsulta estado="carregando" mensagem="Carregando sessões…" />
          )}
          {listing.status === 'error' && (
            <ResourceError
              message={reportError(listing.error, 'Não foi possível carregar as sessões.')}
              retry={listing.reload}
            />
          )}
          {listing.status === 'ready' && (
            <>
              {items.length === 0 && (
                <EstadoConsulta estado="vazio" mensagem="Nenhuma sessão disponível nesta página." />
              )}
              <ResourcePager
                page={page}
                total={listing.data.total_pages}
                onPage={setPage}
                label="Paginação do seletor de sessões"
              />
            </>
          )}
        </section>
        {selected && <ReportContext key={selected} id={selected} />}
      </div>
    </>
  )
}

function ReportContext({ id }: { id: string }) {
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
    return <EstadoConsulta estado="carregando" mensagem="Carregando sessão…" />
  if (detail.status === 'error')
    return (
      <ResourceError
        message={reportError(detail.error, 'Não foi possível carregar a sessão.')}
        retry={detail.reload}
      />
    )
  const { assessment, participations } = detail.data
  const sessionStatus = {
    created: 'Criada',
    in_progress: 'Em andamento',
    finished: 'Finalizada',
  }[assessment.status]
  return (
    <>
      <header className="t30-session">
        <span className={`session-status ${assessment.status}`}>{sessionStatus}</span>
        <h2>{assessment.title}</h2>
        <p>
          {assessment.class_group} · {assessment.teacher.name} · {participations.length}{' '}
          {participations.length === 1 ? 'participante' : 'participantes'}
        </p>
      </header>
      <div className="t30-report-workspace">
        <div className="t30-report-data">
          <SessionReports id={id} participations={participations} />
        </div>
        <aside className="t30-panel t30-report-help">
          <h2>O que vai no relatório</h2>
          <dl>
            <dt>PDF geral</dt>
            <dd>Resumo da sessão, com participantes e alertas.</dd>
            <dt>PDF individual</dt>
            <dd>Detalhes de uma participação, com eventos e computadores usados.</dd>
          </dl>
          <p>A geração continua em segundo plano enquanto você usa o painel.</p>
        </aside>
      </div>
    </>
  )
}
