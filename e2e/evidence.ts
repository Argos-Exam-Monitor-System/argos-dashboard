import { readFile, rm } from 'node:fs/promises'
import type { BrowserContext, Page, TestInfo } from '@playwright/test'
import { unzipSync } from 'fflate'
import { dashboardOrigin, keycloakOrigin, logoutPath, tokenPath } from './environment.ts'

const traceFiles = /(^|\/)[\w.-]+\.(trace|network|stacks)$/
const authenticationData =
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+\b|\bBearer\s+[\w.-]+|(?:set-cookie|authorization):|(?:access_token|refresh_token|id_token(?:_hint)?|code_verifier|session_state|AUTH_SESSION_ID|KEYCLOAK_IDENTITY|KEYCLOAK_SESSION|password)["'=:\s]/i

export function containsAuthenticationData(text: string, secrets: ReadonlySet<string>) {
  return (
    text.includes(keycloakOrigin) ||
    authenticationData.test(text) ||
    [...secrets].some(
      (secret) => text.includes(secret) || text.includes(encodeURIComponent(secret)),
    )
  )
}

export function safeTrace(bytes: Uint8Array, secrets: ReadonlySet<string>) {
  const files = Object.entries(unzipSync(bytes))
  return (
    files.some(([name]) => name.endsWith('.trace')) &&
    files.every(([name, body]) => {
      if (!traceFiles.test(name)) return false
      const text = new TextDecoder().decode(body)
      return (
        (!name.endsWith('.network') || !text.trim()) && !containsAuthenticationData(text, secrets)
      )
    })
  )
}

export function watchAuthentication(context: BrowserContext, password: string) {
  const secrets = new Set([password])
  const responses: Promise<void>[] = []
  let tokenObserved = false
  context.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin !== keycloakOrigin || ![tokenPath, logoutPath].includes(url.pathname)) return
    const body = new URLSearchParams(request.postData() ?? '')
    for (const key of ['code', 'code_verifier', 'refresh_token', 'id_token_hint']) {
      const value = body.get(key)
      if (value) secrets.add(value)
    }
  })
  context.on('response', (response) => {
    if (response.url() !== keycloakOrigin + tokenPath || !response.ok()) return
    responses.push(
      response
        .json()
        .then((tokens) => {
          for (const token of [tokens.access_token, tokens.refresh_token, tokens.id_token]) {
            if (typeof token === 'string') secrets.add(token)
          }
          tokenObserved =
            typeof tokens.access_token === 'string' &&
            typeof tokens.refresh_token === 'string' &&
            typeof tokens.id_token === 'string'
        })
        .catch(() => {
          tokenObserved = false
        }),
    )
  })
  return async () => {
    await Promise.all(responses)
    for (const cookie of await context.cookies(keycloakOrigin)) secrets.add(cookie.value)
    return tokenObserved ? secrets : undefined
  }
}

function canCapture(page: Page) {
  if (page.isClosed()) return false
  const url = new URL(page.url())
  return (
    url.origin === dashboardOrigin &&
    (url.pathname.startsWith('/sessoes') || url.pathname === '/relatorios') &&
    !url.hash &&
    !url.searchParams.has('code') &&
    !url.searchParams.has('state')
  )
}

export async function recordJourney(
  page: Page,
  info: TestInfo,
  audit: ReturnType<typeof watchAuthentication>,
  journey: () => Promise<void>,
) {
  if (!canCapture(page) || !(await audit()))
    throw new Error('Login concluído sem evidência local suficiente para iniciar a captura.')
  const tracing = page.context().tracing
  await tracing.start({ snapshots: false, screenshots: false, sources: false })
  try {
    await journey()
    await tracing.stop()
  } catch (error) {
    const raw = info.outputPath('trace-local.zip')
    try {
      await tracing.stop({ path: raw })
      const secrets = await audit()
      const trace = await readFile(raw)
      if (secrets && safeTrace(trace, secrets)) {
        await info.attach('trace-verificado', { body: trace, contentType: 'application/zip' })
      }
      if (secrets && canCapture(page)) {
        const screenshot = await page.screenshot({
          mask: [page.locator('input')],
          timeout: 3000,
        })
        if (canCapture(page)) {
          await info.attach('tela-da-jornada', { body: screenshot, contentType: 'image/png' })
        }
      }
    } finally {
      await rm(raw, { force: true })
    }
    throw error
  }
}
