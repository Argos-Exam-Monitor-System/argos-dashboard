import { waitFor } from '@testing-library/react'
import Keycloak from 'keycloak-js'
import { entryCodeStore } from '@/features/auth/entryCodes'
import { createSession } from '@/features/auth/session'

vi.mock('keycloak-js', () => ({ default: vi.fn() }))

function mockKeycloak(authenticated: boolean) {
  const client = {
    idToken: authenticated ? 'id-token' : undefined,
    token: 'token-de-teste',
    tokenParsed: { sub: 'docente-de-teste', realm_access: { roles: ['professor'] } },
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

  it('abre o fluxo público do Keycloak com PKCE e permite reutilizar o SSO', async () => {
    const client = mockKeycloak(false)
    const session = createSession()

    await session.initialize()
    expect(session.getStatus()).toBe('anonymous')
    const redirectUri = window.location.origin + '/sessoes'
    expect(client.init).toHaveBeenCalledWith(
      expect.objectContaining({
        flow: 'standard',
        pkceMethod: 'S256',
        redirectUri,
        checkLoginIframe: false,
      }),
    )
    expect(client.init.mock.calls[0][0]).not.toHaveProperty('onLoad')
    expect(client.login).not.toHaveBeenCalled()

    await Promise.all([session.login('/login'), session.login('/login')])
    expect(client.login).toHaveBeenCalledExactlyOnceWith()
  })

  it('permite tentar abrir o login novamente após indisponibilidade', async () => {
    const client = mockKeycloak(false)
    const session = createSession()

    await session.initialize()
    vi.mocked(fetch).mockRejectedValueOnce(new Error())
    await session.login('/sessoes')
    expect(session.getStatus()).toBe('sign-in-error')
    expect(client.login).not.toHaveBeenCalled()

    await session.login('/sessoes')
    expect(client.login).toHaveBeenCalledOnce()
  })

  it.each([
    { callback: 'code=teste', rejected: false, status: 'authenticated' },
    { callback: 'error=access_denied', rejected: true, status: 'sign-in-error' },
  ])(
    'restaura a URL ao concluir a autenticação com $callback',
    async ({ callback, rejected, status }) => {
      const path = '/relatorios?sessao=exemplo#pedidos'
      window.history.replaceState(null, '', path)
      mockKeycloak(false)
      const outgoing = createSession()
      await outgoing.initialize()
      await outgoing.login(path)

      window.history.replaceState(null, '', `/sessoes#state=teste&${callback}`)
      const incoming = mockKeycloak(!rejected)
      if (rejected) incoming.init.mockRejectedValueOnce(new Error())
      const session = createSession()
      await session.initialize()

      expect(incoming.login).not.toHaveBeenCalled()
      expect(session.getStatus()).toBe(status)
      expect(window.location.href).toBe(window.location.origin + path)
      expect(sessionStorage.length).toBe(0)
    },
  )

  it('permite recarregar após uma falha na inicialização do adaptador', async () => {
    const client = mockKeycloak(false)
    client.init.mockRejectedValueOnce(new Error())
    const session = createSession()
    await session.initialize()

    expect(session.getStatus()).toBe('unavailable')
    expect(client.login).not.toHaveBeenCalled()
  })

  it('encerra a sessão no Keycloak antes de apagar os tokens em memória', async () => {
    const client = mockKeycloak(true)
    const session = createSession()

    await session.initialize()
    expect(session.getClaims()).toEqual(client.tokenParsed)
    expect(session.getAccessToken()).toBe(client.token)
    const codes = entryCodeStore(client.tokenParsed.sub)
    const code = { code: 'ABC123', generated_at: '2026-12-10T12:00:00Z' }
    codes.set('sessao', code)
    expect(entryCodeStore(client.tokenParsed.sub).get('sessao')).toEqual(code)
    await session.logout()

    expect(session.getStatus()).toBe('signing-out')
    expect(client.logout).toHaveBeenCalledWith({
      logoutMethod: 'POST',
      redirectUri: window.location.origin + '/login',
    })
    expect(client.logout).toHaveBeenCalledBefore(client.clearToken)
    expect(session.getClaims()).toBeUndefined()
    expect(session.getAccessToken()).toBeUndefined()
    codes.set('sessao', code)
    expect(entryCodeStore(client.tokenParsed.sub).get('sessao')).toBeUndefined()
  })

  it('mantém a aba desconectada após o logout até a próxima autenticação', async () => {
    mockKeycloak(true)
    const session = createSession()
    await session.initialize()
    await session.logout()

    window.history.replaceState(null, '', '/login')
    const client = mockKeycloak(false)
    const returned = createSession()
    await returned.initialize()
    expect(returned.getStatus()).toBe('signed-out')

    window.history.replaceState(null, '', '/sessoes')
    const reloaded = createSession()
    await reloaded.initialize()
    expect(reloaded.getStatus()).toBe('signed-out')
    expect(client.login).not.toHaveBeenCalled()

    await reloaded.login('/sessoes')
    expect(client.login).toHaveBeenCalledExactlyOnceWith({ prompt: 'login' })
    window.history.replaceState(null, '', '/sessoes#state=teste&code=teste')
    mockKeycloak(true)
    const authenticated = createSession()
    await authenticated.initialize()
    expect(authenticated.getStatus()).toBe('authenticated')
    expect(sessionStorage.length).toBe(0)
  })

  it('mantém a opção de tentar sair quando o adaptador rejeita o logout', async () => {
    const client = mockKeycloak(true)
    client.logout.mockRejectedValueOnce(new Error())
    const session = createSession()
    await session.initialize()
    await session.logout()

    expect(session.getStatus()).toBe('sign-out-error')
    expect(sessionStorage.length).toBe(0)
    await session.logout()
    expect(client.logout).toHaveBeenCalledTimes(2)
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
    expect(session.getClaims()).toBeUndefined()
    expect(session.getAccessToken()).toBeUndefined()
    await expect(session.accessToken()).resolves.toBeUndefined()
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
