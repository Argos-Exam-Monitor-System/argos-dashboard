import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { routes } from '@/routes'
import { session, useSessionClaims, useSessionStatus } from '@/features/auth/session'
import { env } from '@/config/env'
import { http } from '@/services/http/cliente'

vi.mock('@/features/auth/session', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/features/auth/session')>()
  return {
    ...original,
    useSessionStatus: vi.fn(),
    useSessionClaims: vi.fn(),
    session: { login: vi.fn(), logout: vi.fn() },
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
    '/sessoes/previa',
    '/presets',
    '/relatorios',
    '/coordenacao',
  ])('CT-091 · participante em %s não carrega recursos', async (path) => {
    env.mockResources = false
    const get = vi.spyOn(http, 'get')
    const post = vi.spyOn(http, 'post')
    const { router } = renderRoute(path, ['participante'])
    expect(await screen.findByRole('heading', { name: 'Acesso negado' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/acesso-negado')
    expect(screen.getAllByRole('link')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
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
  it('oferece o login Keycloak no acesso anônimo por URL', async () => {
    vi.mocked(useSessionStatus).mockReturnValue('anonymous')
    const { router } = renderRoute('/sessoes')
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(router.state.location.pathname).toBe('/login')
    expect(session.login).toHaveBeenCalledOnce()
  })
  it('volta ao login com uma mensagem quando a sessão expira', async () => {
    vi.mocked(useSessionStatus).mockReturnValue('expired')
    const { router } = renderRoute('/relatorios')
    expect(await screen.findByRole('alert')).toHaveTextContent('Sua sessão expirou.')
    expect(router.state.location.pathname).toBe('/login')
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
