import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosRequestConfig } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { routes } from '@/routes'
import { entryCodeStore } from '@/features/auth/entryCodes'
import { session, useSessionClaims, useSessionStatus } from '@/features/auth/session'
import { env } from '@/config/env'
import type { LiveEvent } from '@/features/live/model'
import { http } from '@/services/http/cliente'
import type { Connection } from '@/services/participations'
import type { Report } from '@/services/reports'
import type { AssessmentSession } from '@/services/sessions'

vi.mock('@/config/env', async (importOriginal) => {
  const { env } = await importOriginal<typeof import('@/config/env')>()
  return { env: { ...env, mockResources: true } }
})

vi.mock('@/features/auth/session', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/features/auth/session')>()
  return {
    ...original,
    useSessionStatus: vi.fn(),
    useSessionClaims: vi.fn(),
    session: {
      login: vi.fn(),
      logout: vi.fn(),
      accessToken: vi.fn().mockResolvedValue('token-sintetico'),
      getAccessToken: vi.fn().mockReturnValue('token-sintetico'),
    },
  }
})

vi.mock('@/components/molecules/EvidenceImage', () => ({
  EvidenceImage: () => <img alt="Captura de tela associada ao evento" />,
}))

function renderRoute(path: string, roles = ['professor'], sub = crypto.randomUUID()) {
  vi.mocked(useSessionClaims).mockReturnValue({
    sub,
    name: 'Pessoa de teste',
    realm_access: { roles },
  })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const view = render(<RouterProvider router={router} />)
  return { ...view, router, sub }
}

describe('Navegação do dashboard', () => {
  const originalMode = env.mockResources
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useSessionStatus).mockReturnValue('authenticated')
    env.mockResources = true
  })
  afterEach(() => {
    env.mockResources = originalMode
    vi.restoreAllMocks()
  })

  it.each([
    { roles: ['professor'], links: ['Sessões', 'Presets', 'Relatórios'] },
    { roles: ['coordenador'], links: ['Sessões', 'Presets', 'Relatórios', 'Coordenação'] },
    {
      roles: ['professor', 'coordenador'],
      links: ['Sessões', 'Presets', 'Relatórios', 'Coordenação'],
    },
  ])(
    'CT-012 · abre o destino do login e cria uma sessão própria com $roles',
    async ({ roles, links }) => {
      vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-12-18T12:00').getTime())
      const user = userEvent.setup()
      const first = renderRoute('/login', roles)
      expect(await screen.findByRole('heading', { name: 'Minhas sessões' })).toBeVisible()
      expect(first.router.state.location.pathname).toBe('/sessoes')
      expect(
        within(screen.getByRole('navigation', { name: 'Navegação principal' }))
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['', ...links])
      expect(screen.getByRole('link', { current: 'page', name: 'Sessões' })).toBeVisible()
      await user.type(screen.getByLabelText('Título da avaliação'), 'Sessão própria de teste')
      await user.type(screen.getByLabelText('Turma'), 'INF-3')
      await user.type(screen.getByLabelText('Horário-limite'), '14:00')
      await user.selectOptions(
        screen.getByLabelText('Preset'),
        screen.getByRole('option', { name: 'Programação sem IA' }),
      )
      await user.click(screen.getByRole('button', { name: /Criar sessão/ }))
      expect(await screen.findByRole('status')).toHaveTextContent(
        /Sessão criada. Código de ingresso: [A-F0-9]{6}/,
      )
      const createdRow = (await screen.findByText('Sessão própria de teste')).closest('li')
      expect(createdRow).toHaveTextContent('Criada')
      expect(createdRow).toHaveTextContent('INF-3')
      first.unmount()
      const other = renderRoute('/sessoes', roles)
      await screen.findByRole('link', { name: 'Acompanhar ao vivo: Prova 2 · Redes I' })
      expect(screen.queryByText('Sessão própria de teste')).toBeNull()
      other.unmount()
      renderRoute('/sessoes', roles, first.sub)
      expect(await screen.findByText('Sessão própria de teste')).toBeVisible()
      expect(screen.queryByText(/Código de ingresso/)).toBeNull()
    },
  )

  it.each([
    '/',
    '/login',
    '/sessoes',
    '/sessoes/espera',
    '/sessoes/ao-vivo',
    '/sessoes/demonstracao/ao-vivo',
    '/sessoes/demonstracao/historico',
    '/sessoes/previa',
    '/presets',
    '/relatorios',
    '/coordenacao',
    '/coordenacao/auditoria',
    '/acesso-negado',
    '/rota-inexistente',
  ])('CT-091 · participante em %s não carrega recursos', async (path) => {
    env.mockResources = false
    const get = vi.spyOn(http, 'get')
    const post = vi.spyOn(http, 'post')
    const { router } = renderRoute(path, ['participante'])
    expect(await screen.findByRole('heading', { name: 'Acesso negado' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/acesso-negado')
    expect(screen.getByRole('img', { name: 'ARGOS' })).toBeVisible()
    expect(screen.getByText(/use o aplicativo ARGOS/)).toBeVisible()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByText('Pessoa de teste')).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    const user = userEvent.setup()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Sair' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(session.logout).toHaveBeenCalledOnce()
    expect(get).not.toHaveBeenCalled()
    expect(post).not.toHaveBeenCalled()
  })

  it.each([
    { roles: ['professor'], title: 'Acesso negado' },
    { roles: [], title: 'Acesso negado' },
    { roles: ['coordenador'], title: 'Histórico institucional' },
    { roles: ['professor', 'coordenador'], title: 'Histórico institucional' },
  ])('protege Coordenação por URL para $roles', async ({ roles, title }) => {
    renderRoute('/coordenacao', roles)
    expect(await screen.findByRole('heading', { name: title })).toBeVisible()
  })

  it('apresenta o resumo compacto dos registros de auditoria na demonstração', async () => {
    const user = userEvent.setup()
    renderRoute('/coordenacao/auditoria', ['coordenador'])
    const records = within(screen.getByRole('region', { name: 'Registros' }))
    const entry = await records.findByRole('listitem')
    const report = within(entry)
    expect(report.getByText('Relatório solicitado')).toBeVisible()
    expect(report.getByText('Prova 2 · Redes I')).toBeVisible()
    expect(report.getByText('Docente de demonstração')).toBeVisible()
    expect(report.getByText('demo-audit')).toBeVisible()
    expect(entry.querySelector('time')).toHaveAttribute('datetime', '2026-12-01T13:00:00Z')
    expect(report.getByText('Código da ação')).not.toBeVisible()
    expect(report.getByText('Tipo')).not.toBeVisible()
    await user.click(report.getByText('Relatório solicitado'))
    expect(report.getByText('report.requested')).toBeVisible()
    expect(report.getByText('Relatório geral')).toBeVisible()
  })

  it('nega acesso a conta sem papel autorizado em Sessões', async () => {
    renderRoute('/sessoes', ['offline_access'])
    expect(await screen.findByRole('heading', { name: 'Acesso negado' })).toBeVisible()
    expect(document.title).toBe('Acesso negado | ARGOS Dashboard')
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
  })

  it.each([
    ['/sessoes', 'Minhas sessões'],
    ['/presets', 'Presets'],
    ['/relatorios', 'Relatórios'],
    ['/coordenacao', 'Histórico institucional'],
    ['/coordenacao/auditoria', 'Trilha de auditoria'],
    ['/sessoes/espera', 'Sala de espera'],
    ['/sessoes/demonstracao/ao-vivo', 'Sessão ao vivo'],
    ['/sessoes/demonstracao/historico', 'Histórico da sessão'],
  ])('atualiza o título original no acesso direto a %s', async (path, title) => {
    document.title = 'ARGOS Dashboard'
    renderRoute(path, ['coordenador'])
    await waitFor(() => expect(document.title).toBe(`${title} | ARGOS Dashboard`))
    expect(document.head.querySelectorAll('title')).toHaveLength(1)
  })

  it('navega pelos atalhos com foco no conteúdo e mantém a rota antiga de prévia', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/sessoes/previa')
    expect(await screen.findByRole('heading', { name: 'Prova 2 · Redes I' })).toBeVisible()
    expect(screen.getByRole('img', { name: 'Captura de tela associada ao evento' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/sessoes/demonstracao/ao-vivo')
    expect(document.title).toBe('Sessão ao vivo | ARGOS Dashboard')
    await user.click(screen.getByRole('link', { name: 'Presets' }))
    expect(screen.getByRole('link', { current: 'page', name: 'Presets' })).toBeVisible()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(document.title).toBe('Presets | ARGOS Dashboard')
    await user.click(screen.getByRole('link', { name: /ARGOS/ }))
    expect(router.state.location.pathname).toBe('/sessoes')
    expect(document.title).toBe('Minhas sessões | ARGOS Dashboard')
    const activeCard = await screen.findByRole('link', { name: /Acontecendo agora.*Acompanhar/ })
    await user.click(activeCard)
    expect(router.state.location.pathname).toBe('/sessoes/demonstracao/ao-vivo')
  })
  it('permite alternar o som e expandir o estado da conexão ao vivo', async () => {
    const close = vi.fn().mockResolvedValue(undefined)
    const resume = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'running'
        resume = resume
        close = close
      },
    )
    try {
      const user = userEvent.setup()
      renderRoute('/sessoes/demonstracao/ao-vivo')
      const enable = await screen.findByRole('button', { name: 'Habilitar som dos alertas' })
      await user.click(enable)
      expect(resume).toHaveBeenCalledOnce()
      await user.click(await screen.findByRole('button', { name: 'Desabilitar som dos alertas' }))
      expect(close).toHaveBeenCalledOnce()
      expect(screen.getByRole('button', { name: 'Habilitar som dos alertas' })).toBeEnabled()
      const summary = screen.getByText('Acompanhamento ao vivo').closest('summary')!
      expect(summary.parentElement).not.toHaveAttribute('open')
      await user.click(summary)
      expect(summary.parentElement).toHaveAttribute('open')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it.each(['/', '/login', '/sessoes', '/relatorios?sessao=exemplo#pedidos'])(
    'abre o login do Keycloak automaticamente no acesso anônimo a %s',
    (path) => {
      vi.mocked(useSessionStatus).mockReturnValue('anonymous')
      renderRoute(path)
      expect(document.title).toBe('Entrar | ARGOS Dashboard')
      expect(screen.getByRole('status')).toHaveTextContent('Abrindo o login do Keycloak')
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
      expect(session.login).toHaveBeenCalledExactlyOnceWith(path)
    },
  )

  it('mantém a rota solicitada ao tentar novamente após falha no login', async () => {
    vi.mocked(useSessionStatus).mockReturnValue('sign-in-error')
    const path = '/sessoes/demonstracao/ao-vivo'
    renderRoute(path)
    expect(session.login).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(session.login).toHaveBeenCalledExactlyOnceWith(path)
  })
  it('volta ao login com uma mensagem quando a sessão expira', async () => {
    vi.mocked(useSessionStatus).mockReturnValue('expired')
    renderRoute('/relatorios')
    expect(await screen.findByRole('alert')).toHaveTextContent('Sua sessão expirou.')
    expect(screen.queryByRole('navigation')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar novamente' }))
    expect(session.login).toHaveBeenCalledExactlyOnceWith('/relatorios')
  })
})

const finishedId = '6a35c9f8-7f1f-4d85-8b0a-97e2fbab259a'
const teacherId = 'e44cf11e-b7db-4cdd-97e5-58a522c48ca7'
const principalId = '11111111-1111-4111-8111-111111111111'
const authorizePath = '/api/v1/participations/participation-1/connections/machine-2/authorize'
const requestedConnection: Connection = {
  id: 'machine-2',
  computer: { id: 'computer-2', hostname: 'LAB-TROCA' },
  status: 'online',
  awaiting_authorization: true,
  windows_user: 'aluno-teste',
  windows_user_mismatch: false,
  os: 'Windows',
}
const historicalSession = {
  id: finishedId,
  title: 'Sessão finalizada de teste',
  class_group: 'INF-TESTE',
  teacher: { id: teacherId, name: 'Professora de teste' },
  status: 'finished',
  created_at: '2026-12-01T10:00:00Z',
  code_generated_at: '2026-12-01T10:00:00Z',
  deadline: '2026-12-01T12:00:00Z',
  ended_at: '2026-12-01T12:00:00Z',
}
const recentSession = {
  ...historicalSession,
  id: teacherId,
  title: 'Sessão mais recente',
  teacher: { id: principalId, name: 'Outro professor' },
}

describe('T30 em modo API com transporte simulado', () => {
  let previous: boolean
  const adapter = http.defaults.adapter
  let calls: AxiosRequestConfig[]
  let allowSession: boolean
  let ownSession: boolean
  let computerSwitch: 'none' | 'pending' | 'authorized'
  let sessionStatus: AssessmentSession['status']
  let sessionStartedAt: AssessmentSession['started_at']
  let sessionDeadline: AssessmentSession['deadline']
  let codeGeneratedAt: AssessmentSession['code_generated_at']
  let codeResponse: Promise<void> | undefined
  let reportsBySession: Record<string, Report[]>
  let eventFixtures: LiveEvent[] | undefined

  beforeEach(() => {
    previous = env.mockResources
    env.mockResources = false
    allowSession = true
    ownSession = false
    computerSwitch = 'none'
    sessionStatus = 'finished'
    sessionStartedAt = undefined
    sessionDeadline = historicalSession.deadline
    codeGeneratedAt = historicalSession.code_generated_at
    codeResponse = undefined
    reportsBySession = {}
    eventFixtures = undefined
    calls = []
    vi.mocked(useSessionStatus).mockReturnValue('authenticated')
    http.defaults.adapter = async (config) => {
      calls.push(config)
      const url = config.url ?? ''
      let data: unknown = []
      const assessment = {
        ...historicalSession,
        status: sessionStatus,
        started_at: sessionStartedAt,
        deadline: sessionDeadline,
        code_generated_at: codeGeneratedAt,
        ended_at: sessionStatus === 'finished' ? historicalSession.ended_at : undefined,
      }
      const page = { items: [assessment], total_items: 1, page: 0, size: 20, total_pages: 1 }
      const alert = {
        id: 'event-1',
        type: 'simultaneous_connection',
        occurred_at: historicalSession.created_at,
        received_at: historicalSession.created_at,
        classification: 'alert',
        origin: 'server',
        data: {},
      }
      if (url.includes(finishedId) && !allowSession) {
        throw new AxiosError('Acesso negado', undefined, config, undefined, {
          config,
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          data: {},
        })
      }
      if (url === '/api/v1/sessions') data = { ...page, items: ownSession ? [assessment] : [] }
      if (url === '/api/v1/coordination/sessions') data = page
      if (url === '/api/v1/coordination/sessions' && config.params?.size === 200) {
        const secondPage = config.params.page === 1
        data = {
          items: secondPage ? [historicalSession] : [recentSession],
          page: config.params.page,
          size: 200,
          total_items: 201,
          total_pages: 2,
        }
      }
      if (url === '/api/v1/audit')
        data = {
          ...page,
          total_items: 2,
          items: [
            {
              id: 'audit-1',
              action: 'report.requested',
              entity: 'report',
              user_id: teacherId,
              user_name: historicalSession.teacher.name,
              user_registration: '90000001',
              session_id: finishedId,
              session_title: historicalSession.title,
              occurred_at: historicalSession.ended_at,
              details: { type: 'general' },
            },
            {
              id: 'audit-created',
              action: 'session.created',
              entity: 'session',
              entity_id: finishedId,
              user_id: teacherId,
              user_name: historicalSession.teacher.name,
              user_registration: '90000001',
              session_id: finishedId,
              session_title: historicalSession.title,
              occurred_at: historicalSession.created_at,
              details: {},
            },
          ],
        }
      if (url.endsWith(finishedId)) data = assessment
      if (url === `/api/v1/sessions/${recentSession.id}`) data = recentSession
      if (url.endsWith('/deadline') && config.method === 'patch') {
        sessionDeadline = JSON.parse(config.data).deadline
        data = { ...assessment, deadline: sessionDeadline }
      }
      if (url.endsWith('/start') && config.method === 'post') {
        sessionStatus = 'in_progress'
        data = { ...assessment, status: sessionStatus }
      }
      if (url.endsWith('/code') && config.method === 'post') {
        await codeResponse
        codeGeneratedAt =
          codeGeneratedAt === historicalSession.code_generated_at
            ? '2026-12-01T10:05:00Z'
            : '2026-12-01T10:10:00Z'
        data = {
          code: codeGeneratedAt.endsWith('05:00Z') ? 'NOV123' : 'NOV456',
          generated_at: codeGeneratedAt,
        }
      }
      if (url.endsWith('/end') && config.method === 'post') {
        sessionStatus = 'finished'
        data = { ...assessment, status: sessionStatus, ended_at: historicalSession.ended_at }
      }
      if (url.endsWith('/events'))
        data = {
          ...page,
          items: eventFixtures ?? [alert],
        }
      if (url === '/api/v1/events/event-1/reviewed' && config.method === 'post')
        data = { ...alert, reviewed_at: historicalSession.ended_at, reviewed_by: teacherId }
      if (url === authorizePath && config.method === 'post') {
        computerSwitch = 'authorized'
        data = { ...requestedConnection, awaiting_authorization: false }
      }
      if (url.endsWith('/participations'))
        data = [
          {
            id: 'participation-1',
            participant: { id: 'person-1', name: 'Aluno de teste', registration: '000' },
            status: computerSwitch === 'none' ? 'ended' : 'approved',
            late_entry: false,
            connections: [
              {
                id: 'machine-1',
                computer: { id: 'computer-1', hostname: 'LAB-TESTE' },
                status: computerSwitch === 'pending' ? 'online' : 'closed',
              },
              ...(computerSwitch === 'none'
                ? []
                : [
                    {
                      ...requestedConnection,
                      awaiting_authorization: computerSwitch === 'pending',
                    },
                  ]),
            ],
          },
        ]
      if (url.endsWith('/reports') && config.method === 'get') {
        const id = url.split('/').at(-2) ?? ''
        data = reportsBySession[id] ?? []
      }
      if (url.endsWith('/reports') && config.method === 'post') {
        const request = JSON.parse(config.data)
        data = {
          id: 'report-1',
          session_id: finishedId,
          type: request.type,
          participation_id: request.participation_id,
          status: 'pending',
          requested_at: historicalSession.created_at,
        }
      }
      return {
        config,
        status: config.method === 'post' && url.endsWith('/reports') ? 202 : 200,
        statusText: 'OK',
        headers: {},
        data,
      }
    }
  })

  it.each(['/login', '/sessoes'])(
    'abre o login do Keycloak ao retornar para %s depois de sair',
    async (path) => {
      vi.mocked(useSessionStatus).mockReturnValue('signed-out')
      renderRoute(path)
      expect(screen.getByRole('status')).toHaveTextContent('Abrindo o login do Keycloak…')
      expect(screen.queryByRole('navigation')).toBeNull()
      await waitFor(() => expect(session.login).toHaveBeenCalledExactlyOnceWith(path))
    },
  )

  afterEach(() => {
    sessionStorage.clear()
    http.defaults.adapter = adapter
    env.mockResources = previous
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reúne todas as sessões na lista lateral e filtra os pedidos ao trocar a seleção', async () => {
    const report = {
      status: 'ready',
      requested_at: '2026-12-01T12:30:00Z',
      requested_by: teacherId,
    } as const
    reportsBySession[historicalSession.id] = [
      {
        ...report,
        id: 'report-1',
        session_id: historicalSession.id,
        type: 'individual',
        participation_id: 'participation-1',
      },
    ]
    reportsBySession[recentSession.id] = [
      { ...report, id: 'report-2', session_id: recentSession.id, type: 'general' },
    ]
    const { router } = renderRoute('/relatorios', ['coordenador'])
    const user = userEvent.setup()
    const picker = screen.getByRole('navigation', { name: 'Sessões' })
    const lastSession = await within(picker).findByRole('link', {
      name: /Sessão finalizada de teste/,
    })
    const firstSession = within(picker).getByRole('link', { name: /Sessão mais recente/ })
    expect(screen.queryByRole('navigation', { name: 'Paginação do seletor de sessões' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'O que vai no relatório' })).toBeNull()
    lastSession.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { name: historicalSession.title })).toBeVisible()
    expect(lastSession).toHaveFocus()
    expect(lastSession).toHaveAttribute('aria-current', 'true')
    expect(router.state.location.search).toBe(`?sessao=${historicalSession.id}`)
    let orders = within(screen.getByRole('region', { name: 'Pedidos de relatório' }))
    expect(await orders.findByText('PDF individual', { selector: 'strong' })).toBeVisible()
    expect(orders.queryByText('PDF geral', { selector: 'strong' })).toBeNull()

    await user.click(firstSession)
    expect(await screen.findByRole('heading', { name: recentSession.title })).toBeVisible()
    expect(firstSession).toHaveAttribute('aria-current', 'true')
    expect(lastSession).not.toHaveAttribute('aria-current')
    orders = within(screen.getByRole('region', { name: 'Pedidos de relatório' }))
    expect(await orders.findByText('PDF geral', { selector: 'strong' })).toBeVisible()
    expect(orders.queryByText('PDF individual', { selector: 'strong' })).toBeNull()

    await user.click(within(picker).getByRole('link', { name: 'Limpar seleção' }))
    expect(router.state.location.search).toBe('')
    expect(screen.getByText('Selecione uma sessão para consultar os pedidos.')).toBeVisible()
  })

  it('permite ao coordenador filtrar os professores de todas as páginas de sessões', async () => {
    const { router } = renderRoute(`/relatorios?sessao=${historicalSession.id}`, ['coordenador'])
    const user = userEvent.setup()
    const picker = screen.getByRole('navigation', { name: 'Sessões' })
    const teacher = await within(picker).findByRole('combobox', { name: 'Professor' })
    for (const assessment of [historicalSession, recentSession]) {
      expect(
        within(picker).getByRole('link', { name: new RegExp(assessment.title) }),
      ).toHaveTextContent(assessment.teacher.name)
    }
    expect(
      within(teacher)
        .getAllByRole('option')
        .map(({ textContent }) => textContent),
    ).toEqual(['Todos os professores', recentSession.teacher.name, historicalSession.teacher.name])

    await user.selectOptions(teacher, historicalSession.teacher.id)
    expect(screen.getByRole('heading', { name: historicalSession.title })).toBeVisible()
    expect(
      within(picker).getByRole('link', { name: /Sessão finalizada de teste/ }),
    ).toHaveAttribute('aria-current', 'true')
    expect(within(picker).queryByRole('link', { name: /Sessão mais recente/ })).toBeNull()

    await user.selectOptions(teacher, recentSession.teacher.id)
    expect(new URLSearchParams(router.state.location.search).has('sessao')).toBe(false)
    expect(screen.getByText('Selecione uma sessão para consultar os pedidos.')).toBeVisible()
    await user.click(within(picker).getByRole('link', { name: /Sessão mais recente/ }))
    expect(await screen.findByRole('heading', { name: recentSession.title })).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).get('professor')).toBe(
      recentSession.teacher.id,
    )

    await user.selectOptions(teacher, '')
    expect(within(picker).getByRole('link', { name: /Sessão finalizada de teste/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: recentSession.title })).toBeVisible()
  })

  it('mostra somente as sessões próprias ao professor sem aplicar o filtro de coordenação', async () => {
    ownSession = true
    renderRoute(`/relatorios?professor=${recentSession.teacher.id}`, ['professor'], principalId)
    const picker = screen.getByRole('navigation', { name: 'Sessões' })
    const item = await within(picker).findByRole('link', { name: /Sessão finalizada de teste/ })
    expect(item).toBeVisible()
    expect(item).not.toHaveTextContent(historicalSession.teacher.name)
    expect(within(picker).queryByRole('combobox', { name: 'Professor' })).toBeNull()
    expect(calls.some(({ url }) => url === '/api/v1/coordination/sessions')).toBe(false)
  })

  it('busca pelo título da sessão e combina a busca com o filtro por professor', async () => {
    renderRoute('/relatorios', ['coordenador'])
    const picker = screen.getByRole('navigation', { name: 'Sessões' })
    const teacher = await within(picker).findByRole('combobox', { name: 'Professor' })
    const search = within(picker).getByRole('searchbox', { name: 'Buscar por título' })
    const user = userEvent.setup()

    await user.type(search, '  SESSAO FINALIZADA  ')
    expect(within(picker).getByRole('link', { name: /Sessão finalizada de teste/ })).toBeVisible()
    expect(within(picker).queryByRole('link', { name: /Sessão mais recente/ })).toBeNull()

    await user.selectOptions(teacher, recentSession.teacher.id)
    expect(within(picker).getByText('Nenhuma sessão com esse título.')).toBeVisible()
    await user.clear(search)
    expect(within(picker).getByRole('link', { name: /Sessão mais recente/ })).toBeVisible()
    expect(within(picker).queryByRole('link', { name: /Sessão finalizada de teste/ })).toBeNull()

    await user.type(search, 'INF-TESTE')
    expect(within(picker).getByText('Nenhuma sessão com esse título.')).toBeVisible()
  })

  it('CT-066 e CT-067 · reutiliza a consulta da T26 no Histórico sem som e sem stream', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    renderRoute(`/sessoes/${finishedId}/historico`, ['coordenador'])
    expect(await screen.findByRole('heading', { name: historicalSession.title })).toBeVisible()
    expect(screen.getByText('LAB-TESTE', { exact: false, selector: 'strong' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Conexão simultânea' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Marcar como analisado' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Habilitar som/ })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    { page: 'ao-vivo', status: 'in_progress', role: 'professor', owns: true },
    { page: 'ao-vivo', status: 'in_progress', role: 'coordenador', owns: false },
    { page: 'historico', status: 'finished', role: 'professor', owns: true },
    { page: 'historico', status: 'finished', role: 'coordenador', owns: false },
  ] as const)('traduz linha do tempo e detalhes em $page para $role', async (scenario) => {
    sessionStatus = scenario.status
    ownSession = scenario.owns
    const reported = [
      ['monitoring_started', 'Monitoramento iniciado', 'client', 'record'],
      ['browser_url_changed', 'URL do navegador detectada', 'client', 'record'],
      ['clock_changed', 'Alteração do relógio ou fuso horário', 'client', 'alert'],
      ['event_chain_broken', 'Quebra da cadeia de integridade dos eventos', 'server', 'alert'],
      ['debugger_attached', 'Depurador detectado no cliente', 'client', 'alert'],
      ['client_restarted_offline', 'Cliente reiniciado sem conexão', 'server', 'alert'],
    ] as const
    eventFixtures = reported.map(([type, , origin, classification], index) => {
      const at = new Date(Date.parse(historicalSession.created_at) + index * 1000).toISOString()
      return {
        id: `reported-${index}`,
        type,
        origin,
        classification,
        classification_divergence: false,
        participation_id: 'participation-1',
        connection_id: 'machine-1',
        occurred_at: at,
        received_at: at,
        reviewed_at: type === 'debugger_attached' ? at : undefined,
        data:
          type === 'event_chain_broken'
            ? { reason: 'sequence_gap', description: 'Descrição recebida da API.' }
            : {},
      }
    })
    const unknown: LiveEvent = {
      ...eventFixtures[0],
      id: 'unknown-event',
      type: 'constructor',
      classification_divergence: true,
      data: {},
    }
    let stream!: ReadableStreamDefaultController<Uint8Array>
    const fetch = vi.fn(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({ start: (controller) => (stream = controller) }),
          { headers: { 'content-type': 'text/event-stream' } },
        ),
    )
    vi.stubGlobal('fetch', fetch)
    if (scenario.status === 'finished') eventFixtures.push(unknown)

    renderRoute(`/sessoes/${finishedId}/${scenario.page}`, [scenario.role], principalId)
    if (scenario.status === 'in_progress') {
      expect(await screen.findByText('Conectado', { exact: true })).toBeVisible()
      stream.enqueue(
        new TextEncoder().encode(`event: alerta\ndata: ${JSON.stringify(unknown)}\n\n`),
      )
    }
    const user = userEvent.setup()
    const timeline = within(await screen.findByRole('region', { name: 'Linha do tempo' }))
    const details = within(screen.getByRole('region', { name: 'Detalhes do evento' }))
    for (const [type, label, , classification] of reported) {
      const row = timeline.getByRole('button', { name: new RegExp(label) })
      await user.click(row)
      expect(row).toHaveAttribute('aria-pressed', 'true')
      expect(details.getByRole('heading', { name: label })).toBeVisible()
      expect(details.getByText(classification === 'alert' ? 'Alerta' : 'Informativo')).toBeVisible()
      if (type === 'event_chain_broken') {
        expect(details.getByText('Lacuna na sequência de eventos')).toBeVisible()
        expect(details.getByText('Descrição recebida da API.')).toBeVisible()
      }
    }
    const fallback = 'Tipo de evento não reconhecido'
    await user.click(await timeline.findByRole('button', { name: new RegExp(fallback) }))
    expect(details.getByRole('heading', { name: fallback })).toBeVisible()
    expect(details.getByText(unknown.type, { selector: 'code' })).toBeVisible()
    expect(details.getByText('Alerta')).toBeVisible()
    const review = details.queryByRole('button', { name: 'Marcar como analisado' })
    if (scenario.owns) expect(review).toBeEnabled()
    else expect(review).toBeNull()

    await user.click(timeline.getByRole('button', { name: 'Alertas' }))
    expect(timeline.getByRole('button', { name: new RegExp(fallback) })).toBeVisible()
    expect(timeline.queryByRole('button', { name: /Monitoramento iniciado/ })).toBeNull()
    await user.click(timeline.getByRole('button', { name: 'Informativos' }))
    expect(timeline.getByRole('button', { name: /Monitoramento iniciado/ })).toBeVisible()
    expect(timeline.queryByRole('button', { name: new RegExp(fallback) })).toBeNull()
    await user.click(timeline.getByRole('button', { name: 'Analisados' }))
    expect(details.getByRole('heading', { name: 'Depurador detectado no cliente' })).toBeVisible()
    expect(details.queryByRole('button', { name: 'Marcar como analisado' })).toBeNull()
    if (scenario.status === 'finished') expect(fetch).not.toHaveBeenCalled()
  })

  it('solicita e acompanha o PDF diretamente no Histórico', async () => {
    renderRoute(`/sessoes/${finishedId}/historico`, ['coordenador'])
    const reports = await screen.findByRole('region', { name: 'Pedidos de relatório' })
    await userEvent.click(await within(reports).findByRole('button', { name: 'Gerar relatório' }))
    expect(await within(reports).findByText('Pendente')).toBeVisible()
    expect(calls.filter(({ method }) => method === 'post')).toHaveLength(1)
  })

  it.each(['professor', 'coordenador'])(
    'CT-062 · %s dono revisa um alerta no Histórico',
    async (role) => {
      ownSession = true
      renderRoute(`/sessoes/${finishedId}/historico`, [role], principalId)
      const review = await screen.findByRole('button', { name: 'Marcar como analisado' })
      await userEvent.click(review)
      expect(await screen.findByText(/^Analisado às/)).toBeVisible()
      expect(
        screen.queryByRole('button', { name: 'Marcar como analisado' }),
      ).not.toBeInTheDocument()
      expect(calls.filter(({ method }) => method === 'post').map(({ url }) => url)).toEqual([
        '/api/v1/events/event-1/reviewed',
      ])
    },
  )

  it.each([{ owns: true }, { owns: false }])(
    'CT-032 e CT-092 · aplica a propriedade à troca para coordenador com owns=$owns',
    async ({ owns }) => {
      ownSession = owns
      sessionStatus = 'created'
      computerSwitch = 'pending'
      const user = userEvent.setup()
      renderRoute(`/sessoes/${finishedId}/espera`, ['coordenador'], principalId)
      expect(await screen.findByRole('heading', { name: historicalSession.title })).toBeVisible()
      expect(await screen.findByText('Aguardando autorização')).toBeVisible()
      if (owns) {
        await user.click(
          await screen.findByRole('button', { name: 'Autorizar troca para LAB-TROCA' }),
        )
        await user.click(screen.getByRole('button', { name: 'Confirmar autorização' }))
        expect(await screen.findByText('Troca de computador autorizada.')).toBeVisible()
        await waitFor(() =>
          expect(screen.queryByText('Aguardando autorização')).not.toBeInTheDocument(),
        )
        expect(calls.filter(({ method }) => method === 'post').map(({ url }) => url)).toEqual([
          authorizePath,
        ])
      } else {
        expect(screen.queryByRole('button', { name: /Autorizar troca/ })).not.toBeInTheDocument()
        expect(calls.some(({ method }) => method === 'post')).toBe(false)
      }
    },
  )

  it('aguarda a finalização para liberar o Histórico da sessão', async () => {
    ownSession = true
    sessionStatus = 'in_progress'
    renderRoute(`/sessoes/${finishedId}/historico`, ['professor'], principalId)
    expect(
      await screen.findByText('O histórico fica disponível quando a sessão é finalizada.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Marcar como analisado' })).not.toBeInTheDocument()
    expect(calls.some(({ url }) => url?.endsWith('/reports'))).toBe(false)
  })

  it('CT-069 · trata 403 em Histórico e não inicia a consulta de relatórios', async () => {
    allowSession = false
    renderRoute(`/sessoes/${finishedId}/historico`)
    expect(await screen.findByText('Você não tem acesso a este recurso.')).toBeVisible()
    expect(screen.queryByText(historicalSession.title)).toBeNull()
    expect(calls.some(({ url }) => url?.endsWith('/reports'))).toBe(false)
  })

  it('CT-069 · bloqueia solicitação de relatório pela URL de uma sessão alheia', async () => {
    allowSession = false
    renderRoute(`/relatorios?sessao=${finishedId}`, ['professor'], principalId)
    expect(await screen.findByText('Você não tem acesso a este recurso.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Gerar relatório' })).not.toBeInTheDocument()
    expect(calls.some(({ url }) => url?.endsWith('/reports'))).toBe(false)
  })

  it.each(['created', 'in_progress'] as const)(
    'CT-085 · coordenador solicita PDF individual em sessão alheia no estado %s',
    async (status) => {
      sessionStatus = status
      const user = userEvent.setup()
      renderRoute(`/relatorios?sessao=${finishedId}`, ['coordenador'], principalId)
      await user.selectOptions(await screen.findByLabelText('Tipo de PDF'), 'individual')
      const generate = screen.getByRole('button', { name: 'Gerar relatório' })
      expect(generate).toBeDisabled()
      await user.selectOptions(screen.getByLabelText('Participante'), 'participation-1')
      await user.click(generate)
      const posts = calls.filter(({ method }) => method === 'post')
      expect(posts).toHaveLength(1)
      expect(posts[0].url).toBe(`/api/v1/sessions/${finishedId}/reports`)
      expect(JSON.parse(posts[0].data)).toEqual({
        type: 'individual',
        participation_id: 'participation-1',
      })
    },
  )

  it.each([
    { role: 'professor', owns: true },
    { role: 'coordenador', owns: false },
  ])('aplica a propriedade às ações ao vivo para $role', async ({ role, owns }) => {
    sessionStatus = 'in_progress'
    ownSession = owns
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(new ReadableStream(), {
            headers: { 'content-type': 'text/event-stream' },
          }),
      ),
    )
    const user = userEvent.setup()
    renderRoute(`/sessoes/${finishedId}/ao-vivo`, [role], principalId)
    expect(await screen.findByText('Conectado', { exact: true })).toBeVisible()
    expect(screen.getByText('Professor responsável').nextElementSibling).toHaveTextContent(
      historicalSession.teacher.name,
    )
    expect(screen.getByRole('heading', { name: 'Conexão simultânea' })).toBeVisible()
    if (owns) {
      const end = await screen.findByRole('button', { name: 'Finalizar sessão' })
      expect(screen.getByRole('button', { name: 'Editar horário-limite' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Trocar código' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Marcar como analisado' })).toBeEnabled()
      await user.click(end)
      expect(calls.some(({ method }) => method === 'post')).toBe(false)
      await user.click(screen.getByRole('button', { name: 'Confirmar encerramento' }))
      expect(await screen.findByRole('link', { name: 'Consultar histórico' })).toHaveAttribute(
        'href',
        `/sessoes/${finishedId}/historico`,
      )
      expect(screen.getByText('Sessão encerrada', { exact: true })).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Finalizar sessão' })).not.toBeInTheDocument()
      expect(calls.filter(({ method }) => method === 'post').map(({ url }) => url)).toEqual([
        `/api/v1/sessions/${finishedId}/end`,
      ])
    } else {
      expect(screen.queryByRole('group', { name: 'Ações da sessão' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Finalizar sessão' })).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Marcar como analisado' }),
      ).not.toBeInTheDocument()
      expect(calls.some(({ method }) => method === 'post' || method === 'patch')).toBe(false)
    }
  })

  it('troca o código em sessão própria de coordenador e o leva da Sala de espera para Ao vivo', async () => {
    sessionStatus = 'created'
    ownSession = true
    const codes = entryCodeStore(principalId)
    codes.set(finishedId, { code: 'ABC123', generated_at: codeGeneratedAt })
    let completePost = () => {}
    codeResponse = new Promise<void>((resolve) => {
      completePost = resolve
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(new ReadableStream(), {
            headers: { 'content-type': 'text/event-stream' },
          }),
      ),
    )
    const user = userEvent.setup()
    renderRoute(`/sessoes/${finishedId}/espera`, ['coordenador'], principalId)
    expect(await screen.findByText('ABC123')).toBeVisible()
    expect(screen.getByText('Professor responsável').nextElementSibling).toHaveTextContent(
      historicalSession.teacher.name,
    )
    const posts = () =>
      calls.filter(({ url, method }) => url?.endsWith('/code') && method === 'post')
    await user.click(screen.getByRole('button', { name: 'Trocar código' }))
    const confirm = screen.getByRole('button', { name: 'Confirmar troca' })
    expect(posts()).toHaveLength(0)
    await user.dblClick(confirm)
    expect(confirm).toBeDisabled()
    expect(posts()).toHaveLength(1)
    expect(posts()[0].url).toBe(`/api/v1/sessions/${finishedId}/code`)
    completePost()
    expect(await screen.findByText('NOV123')).toBeVisible()
    expect(screen.queryByText('ABC123')).toBeNull()
    expect(entryCodeStore(principalId).get(finishedId)).toEqual({
      code: 'NOV123',
      generated_at: codeGeneratedAt,
    })

    await user.click(screen.getByRole('button', { name: /Iniciar sessão/ }))
    await user.click(await screen.findByRole('link', { name: 'Acompanhar ao vivo' }))
    const changeCode = await screen.findByRole('button', { name: 'Trocar código' })
    expect(
      screen.queryByRole('complementary', { name: 'Controles da demonstração' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gerar alerta' })).not.toBeInTheDocument()
    expect(screen.getByText('NOV123')).toBeVisible()
    await waitFor(() => expect(changeCode).toBeEnabled())
    await user.click(changeCode)
    expect(screen.getByText(/O código anterior perde a validade/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Confirmar troca' }))
    expect(await screen.findByText('NOV456')).toBeVisible()
    expect(posts()).toHaveLength(2)
  })

  it('CT-017 · edita somente o horário e atualiza o prazo da data local em UTC', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-12-10T10:30').getTime())
    sessionStatus = 'in_progress'
    ownSession = true
    sessionStartedAt = new Date('2026-12-10T09:00').toISOString()
    sessionDeadline = new Date('2026-12-10T11:24').toISOString()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(new ReadableStream(), {
            headers: { 'content-type': 'text/event-stream' },
          }),
      ),
    )

    const user = userEvent.setup()
    renderRoute(`/sessoes/${finishedId}/ao-vivo`, ['professor'], principalId)
    const edit = await screen.findByRole('button', { name: 'Editar horário-limite' })
    await user.click(edit)
    const field = screen.getByLabelText('Novo horário-limite')
    const save = screen.getByRole('button', { name: 'Salvar horário' })
    const patches = () => calls.filter(({ method }) => method === 'patch')
    expect(field).toHaveValue('11:24')

    await user.clear(field)
    await user.click(save)
    expect(field).toHaveAccessibleDescription('Informe o horário-limite.')

    await user.type(field, '11:75')
    await user.click(save)
    expect(field).toHaveAccessibleDescription('Informe um horário válido no formato HH:mm.')
    expect(field).toHaveFocus()

    fireEvent.change(field, { target: { value: '10:29' } })
    await user.click(save)
    expect(screen.getByRole('alert')).toHaveTextContent('Informe um horário-limite futuro.')

    fireEvent.change(field, { target: { value: '13:01' } })
    await user.click(save)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'O horário-limite deve ser de até 4 horas após o início.',
    )
    expect(patches()).toHaveLength(0)

    fireEvent.change(field, { target: { value: '13:00' } })
    await user.click(save)
    expect(await screen.findByText('Horário-limite atualizado.')).toBeVisible()
    expect(patches()).toHaveLength(1)
    expect(patches()[0].url).toBe(`/api/v1/sessions/${finishedId}/deadline`)
    expect(JSON.parse(patches()[0].data)).toEqual({
      deadline: new Date('2026-12-10T13:00').toISOString(),
    })
    await waitFor(() =>
      expect(screen.getByText('Horário-limite').parentElement).toHaveTextContent('13:00'),
    )
    await user.click(edit)
    expect(screen.getByLabelText('Novo horário-limite')).toHaveValue('13:00')
  })

  it('CT-085 · coordenador solicita relatório de uma sessão alheia', async () => {
    renderRoute(`/relatorios?sessao=${finishedId}`, ['coordenador'])
    const header = await screen.findByRole('heading', { name: historicalSession.title, level: 1 })
    const generate = await screen.findByRole('button', { name: 'Gerar relatório' })
    const sessionHeading = header.closest('header')!
    expect(sessionHeading).toContainElement(generate)
    expect(within(sessionHeading).getByText(/Sessão finalizada às/)).toBeVisible()
    expect(within(sessionHeading).getByText('Participantes').parentElement).toHaveTextContent('1')
    expect(within(sessionHeading).getByText('Turma').parentElement).toHaveTextContent('INF-TESTE')
    expect(
      within(sessionHeading).getByText('Professor responsável').parentElement,
    ).toHaveTextContent(historicalSession.teacher.name)
    await userEvent.click(generate)
    expect(await screen.findByText('Pendente')).toBeVisible()
    const post = calls.find(({ method }) => method === 'post')
    expect(post?.url).toBe(`/api/v1/sessions/${finishedId}/reports`)
    expect(JSON.parse(post?.data)).toEqual({ type: 'general' })
  })

  it('mantém o filtro de professor visível e os filtros avançados recolhidos acima das sessões', async () => {
    const user = userEvent.setup()
    renderRoute('/coordenacao', ['coordenador'])
    await screen.findByText(historicalSession.title)
    const sessions = screen.getByRole('region', { name: /^Sessões/ })
    const filters = within(sessions).getByRole('form', { name: 'Filtros das sessões' })
    const heading = within(sessions).getByRole('heading', { name: /^Sessões/ })
    const list = within(sessions).getByRole('list')
    expect(heading.compareDocumentPosition(filters) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(filters.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const fields = within(filters)
    const teacher = fields.getByRole('searchbox', { name: 'Nome do professor' })
    const apply = fields.getByRole('button', { name: 'Aplicar filtros' })
    expect(teacher).toBeVisible()
    expect(fields.getByLabelText('Turma')).not.toBeVisible()
    expect(fields.getByLabelText('Estado')).not.toBeVisible()
    expect(fields.getByLabelText('Início')).not.toBeVisible()
    await user.type(teacher, 'Professora')
    await user.click(apply)
    await waitFor(() =>
      expect(
        calls.filter(({ url }) => url === '/api/v1/coordination/sessions').at(-1)?.params,
      ).toEqual({
        page: 1,
        size: 200,
        class_group: undefined,
        status: undefined,
        from: undefined,
        to: undefined,
      }),
    )
    expect(await within(sessions).findByText(historicalSession.title)).toBeVisible()
    expect(within(sessions).queryByText(recentSession.title)).toBeNull()
    await user.click(fields.getByText('Mais filtros', { exact: true }))
    expect(fields.getByLabelText('Turma')).toBeVisible()
    const start = '2026-12-01T09:00'
    const end = '2026-12-01T13:00'
    await user.type(fields.getByLabelText('Turma'), 'INF-TESTE')
    await user.selectOptions(fields.getByLabelText('Estado'), 'finished')
    fireEvent.change(fields.getByLabelText('Início'), { target: { value: start } })
    fireEvent.change(fields.getByLabelText('Fim'), { target: { value: end } })
    await user.click(apply)
    await waitFor(() =>
      expect(
        calls.some(
          ({ url, params }) =>
            url === '/api/v1/coordination/sessions' &&
            params.teacher_name === undefined &&
            params.status === 'finished' &&
            params.class_group === 'INF-TESTE' &&
            params.from === new Date(start).toISOString() &&
            params.to === new Date(end).toISOString() &&
            params.page === 0,
        ),
      ).toBe(true),
    )
    expect(fields.getByText('Mais filtros (3)')).toBeVisible()
    await user.click(fields.getByRole('button', { name: 'Limpar filtros' }))
    expect(teacher).toHaveValue('')
    expect(fields.getByLabelText('Turma')).toHaveValue('')
    expect(fields.getByLabelText('Estado')).toHaveValue('')
    await waitFor(() =>
      expect(
        calls.filter(({ url }) => url === '/api/v1/coordination/sessions').at(-1)?.params,
      ).toEqual({ page: 0, size: 20 }),
    )
  })

  it('mostra quatro registros recentes e abre a trilha completa com filtros', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/coordenacao', ['coordenador'])
    expect(await screen.findByText('Relatório solicitado')).toBeVisible()
    expect(screen.getByText('Sessão criada')).toBeVisible()
    expect(calls.some(({ url, params }) => url === '/api/v1/audit' && params.size === 4)).toBe(true)
    expect(screen.queryByLabelText('Título da sessão')).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Ver trilha de auditoria completa' }))
    expect(router.state.location.pathname).toBe('/coordenacao/auditoria')
    expect(await screen.findByRole('heading', { name: 'Trilha de auditoria' })).toBeVisible()
    const records = within(
      await within(screen.getByRole('region', { name: 'Registros' })).findByRole('list'),
    )
    const [requested, created] = records.getAllByRole('listitem')
    expect(within(requested).getByText('Código da ação')).not.toBeVisible()
    await user.click(within(requested).getByText('Relatório solicitado'))
    expect(within(requested).getByText('report.requested')).toBeVisible()
    expect(within(requested).getByText('Relatório geral')).toBeVisible()
    expect(within(created).getByText(historicalSession.teacher.name)).toBeVisible()
    expect(within(created).getByText('Matrícula 90000001')).toBeVisible()
    expect(within(created).getByText(historicalSession.title)).toBeVisible()
    expect(created.querySelector('time')).toHaveAttribute('datetime', historicalSession.created_at)
    expect(within(created).getByText('Código da ação')).not.toBeVisible()
    await user.click(within(created).getByText('Sessão criada'))
    expect(within(created).getByText('session.created')).toBeVisible()
    expect(within(created).getByText('Sessão', { exact: true })).toBeVisible()
    expect(calls.filter(({ url }) => url === '/api/v1/coordination/sessions')).toHaveLength(1)
    await user.type(screen.getByLabelText('Título da sessão'), historicalSession.title)
    await user.type(screen.getByLabelText('Nome do usuário'), 'Professora')
    await user.selectOptions(screen.getByLabelText('Ação'), 'Sessão criada')
    await user.click(screen.getByRole('button', { name: 'Filtrar auditoria' }))
    await waitFor(() =>
      expect(
        calls.some(
          ({ url, params }) =>
            url === '/api/v1/audit' &&
            params.session_title === historicalSession.title &&
            params.user_name === 'Professora' &&
            params.action === 'session.created' &&
            params.page === 0,
        ),
      ).toBe(true),
    )
    await user.click(screen.getByRole('link', { name: 'Voltar para Coordenação' }))
    expect(await screen.findByRole('heading', { name: 'Histórico institucional' })).toBeVisible()
  })

  it('protege a trilha completa no acesso direto por professor', async () => {
    renderRoute('/coordenacao/auditoria', ['professor'])
    expect(await screen.findByRole('heading', { name: 'Acesso negado' })).toBeVisible()
    expect(calls).toHaveLength(0)
  })
})
