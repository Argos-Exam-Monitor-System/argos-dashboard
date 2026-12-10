import { useSyncExternalStore } from 'react'
import Keycloak from 'keycloak-js'
import { env } from '@/config/env'
import { clearEntryCodes } from '@/features/auth/entryCodes'
import { sessionPath } from '@/routes/dashboard'

export const loginPath = '/login'
const returnPathKey = 'argos.authReturnPath'
const signedOutKey = 'argos.signedOut'

function restoreReturnPath(storage: Storage) {
  const path = storage.getItem(returnPathKey)
  storage.removeItem(returnPathKey)
  if (!path?.startsWith('/')) return

  const url = new URL(path, window.location.origin)
  if (url.origin === window.location.origin) window.history.replaceState(null, '', url)
}

export type SessionStatus =
  | 'checking'
  | 'anonymous'
  | 'authenticated'
  | 'expired'
  | 'unavailable'
  | 'signing-in'
  | 'sign-in-error'
  | 'signing-out'
  | 'signed-out'
  | 'sign-out-error'

const timeoutMs = 12_000

async function withTimeout<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('Tempo de resposta do Keycloak excedido.')),
      timeoutMs,
    )
  })

  try {
    return await Promise.race([operation, timeout])
  } finally {
    clearTimeout(timer)
  }
}

async function checkAvailability() {
  const { url, realm } = env.keycloak
  const issuer = `${url.replace(/\/+$/, '')}/realms/${encodeURIComponent(realm)}`
  const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
    signal: AbortSignal.timeout(timeoutMs),
  })

  if (!response.ok) throw new Error('Keycloak indisponível.')
}

export function createSession() {
  let client: Keycloak | undefined
  let status: SessionStatus = 'checking'
  let discardTokens = false
  let renewal: { promise: Promise<void>; forced: boolean } | undefined
  const listeners = new Set<() => void>()

  function setStatus(next: SessionStatus) {
    status = next
    listeners.forEach((listener) => listener())
  }

  async function accessToken(minValidity = 30): Promise<string | undefined> {
    const keycloak = client
    if (status !== 'authenticated' || !keycloak) return
    const forced = minValidity < 0
    if (renewal && forced && !renewal.forced) {
      const previousToken = keycloak.token
      await renewal.promise
      if (status !== 'authenticated') return
      if (previousToken !== keycloak.token) return keycloak.token
      return accessToken(minValidity)
    }
    renewal ??= {
      forced,
      promise: withTimeout(keycloak.updateToken(minValidity))
        .then(() => undefined)
        .catch(async () => {
          if (status !== 'authenticated') return
          discardTokens = true
          await keycloak.clearToken()
          setStatus('expired')
        })
        .finally(() => {
          renewal = undefined
        }),
    }
    await renewal.promise
    if (status === 'authenticated') return keycloak.token
  }

  async function initialize() {
    let storage: Storage | undefined
    let isCallback = false
    try {
      const keycloak = new Keycloak(env.keycloak)
      client = keycloak
      storage = window.sessionStorage
      const { origin, pathname, hash } = window.location
      const redirectUri = new URL(sessionPath, origin).href
      const params = new URLSearchParams(hash.slice(1))
      isCallback =
        pathname === sessionPath &&
        params.has('state') &&
        (params.has('code') || params.has('error'))
      keycloak.onTokenExpired = () => void accessToken(-1)
      const clearLateTokens = () => {
        if (discardTokens) void keycloak.clearToken()
      }
      keycloak.onAuthSuccess = clearLateTokens
      keycloak.onAuthRefreshSuccess = () => {
        clearLateTokens()
        listeners.forEach((listener) => listener())
      }

      const authenticated = await withTimeout(
        keycloak.init({
          flow: 'standard',
          pkceMethod: 'S256',
          responseMode: 'fragment',
          checkLoginIframe: false,
          redirectUri,
        }),
      )
      if (isCallback) restoreReturnPath(storage)
      else storage.removeItem(returnPathKey)
      if (authenticated) {
        storage.removeItem(signedOutKey)
        setStatus('authenticated')
      } else if (isCallback) {
        setStatus('sign-in-error')
      } else {
        setStatus(storage.getItem(signedOutKey) ? 'signed-out' : 'anonymous')
      }
    } catch {
      if (isCallback && storage) restoreReturnPath(storage)
      discardTokens = true
      await client?.clearToken()
      setStatus(isCallback ? 'sign-in-error' : 'unavailable')
    }
  }

  async function login(returnPath: string) {
    if (!client || !['anonymous', 'expired', 'signed-out', 'sign-in-error'].includes(status)) return

    setStatus('signing-in')
    try {
      await checkAvailability()
      const storage = window.sessionStorage
      storage.setItem(returnPathKey, returnPath)
      if (storage.getItem(signedOutKey)) await client.login({ prompt: 'login' })
      else await client.login()
    } catch {
      setStatus('sign-in-error')
    }
  }

  async function logout() {
    if (!client || (status !== 'authenticated' && status !== 'sign-out-error')) return

    setStatus('signing-out')
    let storage: Storage | undefined
    try {
      await checkAvailability()
      storage = window.sessionStorage
      clearEntryCodes(storage)
      storage.setItem(signedOutKey, '1')
      await client.logout({
        // O POST mantém o ID token fora da URL. Sem token, o Keycloak pode pedir confirmação.
        logoutMethod: client.idToken ? 'POST' : 'GET',
        redirectUri: new URL(loginPath, window.location.origin).href,
      })
    } catch {
      storage?.removeItem(signedOutKey)
      setStatus('sign-out-error')
    } finally {
      discardTokens = true
      await client.clearToken()
    }
  }

  return {
    initialize,
    login,
    logout,
    getStatus: () => status,
    getClaims: () => (status === 'authenticated' ? client?.tokenParsed : undefined),
    getAccessToken: () => (status === 'authenticated' ? client?.token : undefined),
    accessToken,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const session = createSession()

export function useSessionStatus() {
  return useSyncExternalStore(session.subscribe, session.getStatus)
}

export function useSessionClaims() {
  return useSyncExternalStore(session.subscribe, session.getClaims)
}
