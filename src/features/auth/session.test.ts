import { waitFor } from '@testing-library/react'
import Keycloak from 'keycloak-js'
import { createSession } from '@/features/auth/session'

vi.mock('keycloak-js', () => ({ default: vi.fn() }))

function mockKeycloak(authenticated: boolean) {
  const client = {
    idToken: authenticated ? 'id-token' : undefined,
    init: vi.fn<Keycloak['init']>().mockResolvedValue(authenticated),
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    updateToken: vi.fn().mockResolvedValue(true),
    clearToken: vi.fn().mockResolvedValue(undefined),
    onTokenExpired: undefined as (() => void) | undefined,
  }
  vi.mocked(Keycloak).mockImplementation(function () {
    return client as unknown as Keycloak
  })
  return client
}

describe('Sessão do Keycloak', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true })))
  afterEach(() => {
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
    sessionStorage.clear()
  })

  it('configura o fluxo público e abre o login por ação do usuário', async () => {
    const client = mockKeycloak(false)
    const session = createSession()

    await session.initialize()
    expect(session.getStatus()).toBe('anonymous')
    const redirectUri = window.location.origin + '/sessoes'
    expect(client.init).toHaveBeenCalledWith(
      expect.objectContaining({
        onLoad: 'check-sso',
        flow: 'standard',
        pkceMethod: 'S256',
        redirectUri,
        checkLoginIframe: false,
      }),
    )
    expect(client.init.mock.calls[0][0]).not.toHaveProperty('silentCheckSsoRedirectUri')
    expect(client.login).not.toHaveBeenCalled()

    await session.login()
    expect(client.login).toHaveBeenCalledWith({ prompt: 'login' })
  })

  it('permite tentar abrir o login novamente após indisponibilidade', async () => {
    const client = mockKeycloak(false)
    const session = createSession()

    await session.initialize()
    vi.mocked(fetch).mockRejectedValueOnce(new Error())
    await session.login()
    expect(session.getStatus()).toBe('sign-in-error')
    expect(client.login).not.toHaveBeenCalled()

    await session.login()
    expect(client.login).toHaveBeenCalledOnce()
  })

  it.each([
    { callback: 'code=teste', authenticated: true, status: 'authenticated' },
    { callback: 'error=login_required', authenticated: false, status: 'anonymous' },
  ])(
    'restaura a URL após a verificação SSO com $callback',
    async ({ callback, authenticated, status }) => {
      const path = '/relatorios?sessao=exemplo#pedidos'
      window.history.replaceState(null, '', path)
      const outgoing = mockKeycloak(false)
      let finishNavigation!: (authenticated: boolean) => void
      outgoing.init.mockReturnValue(
        new Promise((resolve) => {
          finishNavigation = resolve
        }),
      )
      const beforeNavigation = createSession().initialize()
      await waitFor(() => expect(outgoing.init).toHaveBeenCalledOnce())

      window.history.replaceState(null, '', `/sessoes#state=teste&${callback}`)
      const incoming = mockKeycloak(authenticated)
      const session = createSession()
      await session.initialize()

      expect(incoming.init).toHaveBeenCalledWith(expect.objectContaining({ onLoad: undefined }))
      expect(session.getStatus()).toBe(status)
      expect(window.location.href).toBe(window.location.origin + path)
      expect(sessionStorage.length).toBe(0)

      finishNavigation(false)
      await beforeNavigation
    },
  )

  it('exibe indisponibilidade antes de iniciar o redirecionamento SSO', async () => {
    const client = mockKeycloak(false)
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response)
    const session = createSession()
    await session.initialize()

    expect(session.getStatus()).toBe('unavailable')
    expect(client.init).not.toHaveBeenCalled()
  })

  it('encerra a sessão no Keycloak antes de apagar os tokens em memória', async () => {
    const client = mockKeycloak(true)
    const session = createSession()

    await session.initialize()
    await session.logout()

    expect(session.getStatus()).toBe('signing-out')
    expect(client.logout).toHaveBeenCalledWith({
      logoutMethod: 'POST',
      redirectUri: window.location.origin + '/login',
    })
    expect(client.logout).toHaveBeenCalledBefore(client.clearToken)
  })

  it('renova ao expirar e limpa a sessão em caso de falha', async () => {
    const client = mockKeycloak(true)
    const session = createSession()
    await session.initialize()

    client.onTokenExpired?.()
    expect(client.updateToken).toHaveBeenCalledWith(-1)
    expect(session.getStatus()).toBe('authenticated')
    await session.accessToken()
    expect(client.updateToken).toHaveBeenCalledTimes(1)

    client.updateToken.mockRejectedValueOnce(new Error())
    client.onTokenExpired?.()
    await waitFor(() => expect(session.getStatus()).toBe('expired'))
    expect(client.clearToken).toHaveBeenCalledOnce()
  })

  it('atende renovação forçada durante uma verificação de validade', async () => {
    const client = mockKeycloak(true)
    const session = createSession()
    await session.initialize()

    await Promise.all([session.accessToken(), session.accessToken(-1)])
    expect(client.updateToken).toHaveBeenNthCalledWith(1, 30)
    expect(client.updateToken).toHaveBeenNthCalledWith(2, -1)
  })
})
