import { useCallback, useState, type FormEvent } from 'react'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { PeriodFields } from '@/components/molecules/PeriodFields'
import { ResourceError } from '@/components/molecules/ResourceError'
import { ResourcePager } from '@/components/molecules/ResourcePager'
import { SessionLink } from '@/components/molecules/SessionLink'
import { AuditPreview } from '@/components/organisms/AuditTrail'
import { env } from '@/config/env'
import { sessionUuid } from '@/features/live/api'
import { field, period } from '@/services/filterFields'
import { reportError } from '@/services/reports'
import { listSessions, type SessionFilters } from '@/services/sessions'
import { useResource } from '@/services/useResource'
import { useDashboardIdentity } from '@/services/useSessionAccess'
import './ReportsHistoryCoordination.css'
import './CoordinationPage.css'

const statuses = { created: 'Criada', in_progress: 'Em andamento', finished: 'Finalizada' } as const
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function CoordinationPage() {
  const {
    teacher: { id, name },
  } = useDashboardIdentity()
  const [query, setQuery] = useState<{
    page: number
    filters: SessionFilters
    teacherById?: boolean
  }>({
    page: 0,
    filters: {},
  })
  const [references, setReferences] = useState({
    people: new Map<string, string>(),
    sessions: new Map<string, string>(),
  })
  const [validation, setValidation] = useState('')
  const load = useCallback(
    async (signal: AbortSignal) => {
      const page = await listSessions({ id, name }, true, query.filters, query.page, 20, signal)
      if (!signal.aborted)
        setReferences((current) => ({
          people: new Map([
            ...current.people,
            ...page.items.map(({ teacher }) => [teacher.id, teacher.name] as const),
          ]),
          sessions: new Map([
            ...current.sessions,
            ...page.items.map(({ id, title }) => [id, title] as const),
          ]),
        }))
      return page
    },
    [id, name, query],
  )
  const results = useResource(load)
  const activeFilters = [
    query.teacherById,
    query.filters.class_group,
    query.filters.status,
    query.filters.from || query.filters.to,
  ].filter(Boolean).length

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
        teacherById: Boolean(explicitId),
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
      <title>Histórico institucional | ARGOS Dashboard</title>
      <header className="page-heading coord-heading">
        <div className="container">
          <form
            className="coord-filter"
            onSubmit={filter}
            aria-label="Filtros das sessões"
            onReset={() => {
              setQuery({ page: 0, filters: {} })
              setValidation('')
            }}
          >
            <div className="coord-heading-title">
              <p>Supervisão e auditoria</p>
              <h1>Histórico institucional</h1>
            </div>
            <div className="coord-filter-primary">
              <label>
                Professor
                <select
                  className="project-select"
                  name="teacher_id"
                  onChange={(event) => {
                    const uuid = event.currentTarget.form?.elements.namedItem('teacher_uuid')
                    if (uuid instanceof HTMLInputElement) uuid.value = ''
                  }}
                >
                  <option value="">Todos os professores</option>
                  {[...references.people]
                    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
                    .map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                </select>
              </label>
              <button className="login-action">Filtrar sessões</button>
            </div>
            <details className="coord-filter-extra">
              <summary>
                Mais filtros{activeFilters > 0 && ` (${activeFilters})`}
                <InterfaceIcon name="down" />
              </summary>
              <div className="t30-filter-card">
                <div className="t30-filter-grid">
                  <div className="session-field">
                    <label htmlFor="coord-teacher-id">UUID do professor</label>
                    <input
                      id="coord-teacher-id"
                      name="teacher_uuid"
                      aria-describedby="coord-teacher-uuid-help"
                    />
                    <small id="coord-teacher-uuid-help">
                      Use quando o nome não estiver entre as sessões consultadas.
                    </small>
                  </div>
                  <div className="session-field">
                    <label htmlFor="coord-class-group">Turma</label>
                    <input
                      id="coord-class-group"
                      name="class_group"
                      maxLength={100}
                      placeholder="Ex.: INF-3"
                    />
                  </div>
                  <div className="session-field">
                    <label htmlFor="coord-status">Estado</label>
                    <select id="coord-status" name="status">
                      <option value="">Todos os estados</option>
                      {Object.entries(statuses).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <PeriodFields
                  label="Período de criação"
                  hint="A data e a hora de fim ficam fora do intervalo."
                />
                <div className="t30-filter-actions">
                  <button type="reset" className="t17-secondary">
                    Limpar filtros
                  </button>
                  <button className="login-action">Aplicar filtros</button>
                </div>
              </div>
            </details>
            {validation && (
              <p className="coord-filter-error" role="alert">
                {validation}
              </p>
            )}
          </form>
        </div>
      </header>
      <div className="container coord-content">
        <section className="coord-sessions" aria-labelledby="coordination-sessions">
          <h2 id="coordination-sessions">
            Sessões{results.status === 'ready' && ':'}
            <span className="coord-session-count" role="status">
              {results.status === 'ready' &&
                ` ${results.data.total_items} ${results.data.total_items === 1 ? 'encontrada' : 'encontradas'}`}
            </span>
          </h2>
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
              {!results.data.items.length && (
                <EstadoConsulta estado="vazio" mensagem="Nenhuma sessão nesta página." />
              )}
              <ul className="t30-list coord-session-list">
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
                        <SessionLink id={item.id} destination="live" />
                      )}
                      {item.status === 'finished' && (
                        <SessionLink id={item.id} destination="history" />
                      )}
                      <SessionLink id={item.id} destination="report" />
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
        <AuditPreview people={references.people} sessions={references.sessions} />
        {env.mockResources && (
          <p className="coord-demo">Sessões e registros são dados de demonstração.</p>
        )}
      </div>
    </>
  )
}
