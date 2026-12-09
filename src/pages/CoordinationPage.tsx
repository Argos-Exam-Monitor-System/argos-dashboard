import { useCallback, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { AuditTrail } from '@/components/organisms/AuditTrail'
import { PageHeading } from '@/components/molecules/PageHeading'
import { PeriodFields } from '@/components/molecules/PeriodFields'
import { ResourceError } from '@/components/molecules/ResourceError'
import { ResourcePager } from '@/components/molecules/ResourcePager'
import { env } from '@/config/env'
import { sessionUuid } from '@/features/live/api'
import { historySessionPath, liveSessionPath, reportSessionPath } from '@/routes/dashboard'
import { field, period } from '@/services/filterFields'
import { reportError } from '@/services/reports'
import { listSessions, type SessionFilters } from '@/services/sessions'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity } from '@/services/useSessionAccess'
import './ReportsHistoryCoordination.css'

const statuses = { created: 'Criada', in_progress: 'Em andamento', finished: 'Finalizada' } as const
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function CoordinationPage() {
  const {
    teacher: { id, name },
  } = useDashboardIdentity()
  const [query, setQuery] = useState<{ page: number; filters: SessionFilters }>({
    page: 0,
    filters: {},
  })
  const [people, setPeople] = useState(new Map<string, string>())
  const [validation, setValidation] = useState('')
  const load = useCallback(
    async (signal: AbortSignal) => {
      const page = await listSessions({ id, name }, true, query.filters, query.page, 20, signal)
      if (!signal.aborted)
        setPeople(
          (current) =>
            new Map([
              ...current,
              ...page.items.map(({ teacher }) => [teacher.id, teacher.name] as const),
            ]),
        )
      return page
    },
    [id, name, query],
  )
  const results = useResource(load)

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      const explicitId = field(data, 'teacher_uuid')
      const status = field(data, 'status') as SessionFilters['status']
      if (explicitId && !sessionUuid.test(explicitId))
        throw new Error('Informe um UUID válido para o professor.')
      setQuery({
        page: 0,
        filters: {
          teacher_id: explicitId ?? field(data, 'teacher_id'),
          class_group: field(data, 'class_group'),
          status,
          ...period(data),
        },
      })
      setValidation('')
    } catch (error) {
      setValidation((error as Error).message)
    }
  }

  return (
    <>
      <PageHeading title="Histórico institucional" />
      <div className="container sessions-content t30-content t30-coordination">
        {env.mockResources && <p className="t17-muted">Demonstração com dados fictícios.</p>}
        <section className="t17-full t30-panel" aria-labelledby="coordination-sessions">
          <h2 id="coordination-sessions">Sessões</h2>
          <form className="t30-filter" onSubmit={filter} aria-label="Filtros das sessões">
            <label>
              Professor encontrado nas sessões consultadas
              <select name="teacher_id">
                <option value="">Qualquer professor</option>
                {[...people]
                  .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
                  .map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Ou informe o UUID do professor
              <input name="teacher_uuid" />
            </label>
            <label>
              Turma
              <input name="class_group" maxLength={100} />
            </label>
            <label>
              Estado
              <select name="status">
                <option value="">Todos</option>
                {Object.entries(statuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <PeriodFields label="Período de criação, com fim exclusivo" />
            <button className="login-action">Filtrar sessões</button>
          </form>
          {validation && <p role="alert">{validation}</p>}
          {results.status === 'loading' && (
            <EstadoConsulta estado="carregando" mensagem="Carregando sessões…" />
          )}
          {results.status === 'error' && (
            <ResourceError
              message={reportError(results.error, 'Não foi possível carregar as sessões.')}
              retry={results.reload}
            />
          )}
          {results.status === 'ready' && (
            <>
              <p role="status">
                {results.data.total_items}{' '}
                {results.data.total_items === 1 ? 'sessão encontrada' : 'sessões encontradas'}
              </p>
              {!results.data.items.length && (
                <EstadoConsulta estado="vazio" mensagem="Nenhuma sessão nesta página." />
              )}
              <ul className="t30-list">
                {results.data.items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.title}</strong>
                      <p className="t17-muted">
                        {item.teacher.name} · {item.class_group} ·{' '}
                        <time dateTime={item.created_at}>
                          {date.format(new Date(item.created_at))}
                        </time>
                      </p>
                    </div>
                    <div className="t30-row-actions">
                      <span className={`session-status ${item.status}`}>
                        {statuses[item.status]}
                      </span>
                      {item.status === 'in_progress' && (
                        <Link className="workflow-link" to={liveSessionPath(item.id)}>
                          Ao vivo
                        </Link>
                      )}
                      {item.status === 'finished' && (
                        <Link className="workflow-link" to={historySessionPath(item.id)}>
                          Histórico
                        </Link>
                      )}
                      <Link className="workflow-link" to={reportSessionPath(item.id)}>
                        Relatórios
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              <ResourcePager
                page={query.page}
                total={results.data.total_pages}
                onPage={(page) => setQuery({ ...query, page })}
                label="Paginação das sessões institucionais"
              />
            </>
          )}
        </section>
        <AuditTrail people={people} />
      </div>
    </>
  )
}
