import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosRequestConfig } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { routes } from '@/routes'
import { session, useSessionClaims, useSessionStatus } from '@/features/auth/session'
import { env } from '@/config/env'
import { http } from '@/services/http/cliente'
import type { Connection } from '@/services/participations'
import type { AssessmentSession } from '@/services/sessions'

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
      await user.type(screen.getByLabelText('Horário-limite'), '2026-12-18T14:00')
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

  it('nega acesso a conta sem papel autorizado em Sessões', async () => {
    renderRoute('/sessoes', ['offline_access'])
    expect(await screen.findByRole('heading', { name: 'Acesso negado' })).toBeVisible()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
  })

  it('navega pelos atalhos com foco no conteúdo e mantém a rota antiga de prévia', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/sessoes/previa')
    expect(await screen.findByRole('heading', { name: 'Prova 2 · Redes I' })).toBeVisible()
    expect(screen.getByRole('img', { name: 'Captura de tela associada ao evento' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/sessoes/demonstracao/ao-vivo')
    await user.click(screen.getByRole('link', { name: 'Presets' }))
    expect(screen.getByRole('link', { current: 'page', name: 'Presets' })).toBeVisible()
    expect(screen.getByRole('main')).toHaveFocus()
    await user.click(screen.getByRole('link', { name: /ARGOS/ }))
    expect(router.state.location.pathname).toBe('/sessoes')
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
  deadline: '2026-12-01T12:00:00Z',
  ended_at: '2026-12-01T12:00:00Z',
}

describe('T30 em modo API com transporte simulado', () => {
  let previous: boolean
  const adapter = http.defaults.adapter
  let calls: AxiosRequestConfig[]
  let allowSession: boolean
  let ownSession: boolean
  let computerSwitch: 'none' | 'pending' | 'authorized'
  let sessionStatus: AssessmentSession['status']

  beforeEach(() => {
    previous = env.mockResources
    env.mockResources = false
    allowSession = true
    ownSession = false
    computerSwitch = 'none'
    sessionStatus = 'finished'
    calls = []
    vi.mocked(useSessionStatus).mockReturnValue('authenticated')
    http.defaults.adapter = async (config) => {
      calls.push(config)
      const url = config.url ?? ''
      let data: unknown = []
      const assessment = {
        ...historicalSession,
        status: sessionStatus,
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
          items: secondPage
            ? [historicalSession]
            : [{ ...historicalSession, id: teacherId, title: 'Sessão mais recente' }],
          page: config.params.page,
          size: 200,
          total_items: 201,
          total_pages: 2,
        }
      }
      if (url === '/api/v1/audit')
        data = {
          ...page,
          items: [
            {
              id: 'audit-1',
              action: 'report.requested',
              entity: 'report',
              occurred_at: historicalSession.created_at,
            },
          ],
        }
      if (url.endsWith(finishedId)) data = assessment
      if (url.endsWith('/end') && config.method === 'post') {
        sessionStatus = 'finished'
        data = { ...assessment, status: sessionStatus, ended_at: historicalSession.ended_at }
      }
      if (url.endsWith('/events'))
        data = {
          ...page,
          items: [alert],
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
    http.defaults.adapter = adapter
    env.mockResources = previous
    vi.unstubAllGlobals()
  })

  it('reúne as sessões de todas as páginas no seletor de relatórios', async () => {
    renderRoute('/relatorios', ['coordenador'])
    const picker = await screen.findByRole('combobox', { name: 'Sessão' })
    const lastSession = await within(picker).findByRole('option', { name: historicalSession.title })
    expect(within(picker).getByRole('option', { name: 'Sessão mais recente' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginação do seletor de sessões' })).toBeNull()
    await userEvent.selectOptions(picker, lastSession)
    expect(await screen.findByRole('heading', { name: historicalSession.title })).toBeVisible()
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

  it('mantém os filtros avançados de Coordenação recolhidos e os aplica no servidor', async () => {
    const user = userEvent.setup()
    renderRoute('/coordenacao', ['coordenador'])
    await screen.findByText(historicalSession.title)
    expect(screen.getByLabelText('Estado')).not.toBeVisible()
    await user.type(screen.getByLabelText('Nome do professor'), 'Professora')
    await user.click(screen.getByText('Mais filtros'))
    await user.type(screen.getByLabelText('Turma'), 'INF-TESTE')
    await user.selectOptions(screen.getByLabelText('Estado'), 'finished')
    await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() =>
      expect(
        calls.some(
          ({ url, params }) =>
            url === '/api/v1/coordination/sessions' &&
            params.teacher_name === 'Professora' &&
            params.status === 'finished' &&
            params.class_group === 'INF-TESTE' &&
            params.page === 0,
        ),
      ).toBe(true),
    )
  })

  it('mostra quatro registros recentes e abre a trilha completa com filtros', async () => {
    const user = userEvent.setup()
    const { router } = renderRoute('/coordenacao', ['coordenador'])
    expect(await screen.findByText('Relatório solicitado')).toBeVisible()
    expect(calls.some(({ url, params }) => url === '/api/v1/audit' && params.size === 4)).toBe(true)
    expect(screen.queryByLabelText('Título da sessão')).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Ver trilha de auditoria completa' }))
    expect(router.state.location.pathname).toBe('/coordenacao/auditoria')
    expect(await screen.findByRole('heading', { name: 'Trilha de auditoria' })).toBeVisible()
    expect(await screen.findByText('Não informado')).toBeVisible()
    await user.type(screen.getByLabelText('Título da sessão'), historicalSession.title)
    await user.type(screen.getByLabelText('Nome do usuário'), 'Professora')
    await user.selectOptions(screen.getByLabelText('Ação'), 'report.requested')
    await user.click(screen.getByRole('button', { name: 'Filtrar auditoria' }))
    await waitFor(() =>
      expect(
        calls.some(
          ({ url, params }) =>
            url === '/api/v1/audit' &&
            params.session_title === historicalSession.title &&
            params.user_name === 'Professora' &&
            params.action === 'report.requested' &&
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
