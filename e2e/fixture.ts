import { expect, test as base, type Page } from '@playwright/test'
import { authPath, clientId, dashboardOrigin, keycloakOrigin } from './environment.ts'
import { watchAuthentication } from './evidence.ts'

export const test = base.extend<{
  audit: ReturnType<typeof watchAuthentication>
}>({
  audit: [
    async ({ context }, use) => {
      const password = process.env.ARGOS_E2E_PASSWORD
      if (!password) throw new Error('A credencial temporária da T53 não foi provisionada.')

      let blocked = 0
      await context.route('**/*', async (route) => {
        const { origin, pathname } = new URL(route.request().url())
        if (
          (origin !== dashboardOrigin && origin !== keycloakOrigin) ||
          /^\/api\/v1(?:\/|$)/.test(pathname)
        ) {
          blocked += 1
          await route.abort('blockedbyclient')
          return
        }
        await route.continue()
      })

      await use(watchAuthentication(context, password))
      expect(blocked, 'Tentativas de acesso à API ou a origens fora do ambiente E2E').toBe(0)
    },
    { auto: true },
  ],
})

export { expect }

export async function keycloakForm(page: Page) {
  await expect(page).toHaveURL(
    (url) =>
      url.origin === keycloakOrigin &&
      url.pathname === authPath &&
      url.searchParams.get('client_id') === clientId &&
      url.searchParams.get('response_type') === 'code' &&
      url.searchParams.get('code_challenge_method') === 'S256' &&
      Boolean(url.searchParams.get('code_challenge')),
  )
  await expect(page.getByLabel(/username|email|usuário/i)).toBeVisible()
  await expect(page.getByRole('main').locator('input[type=password]')).toBeVisible()
}

export async function enter(
  page: Page,
  username: 'professor-e2e' | 'participante-e2e',
  route = '/sessoes',
) {
  try {
    await page.goto(route)
    await keycloakForm(page)
    await page.getByLabel(/username|email|usuário/i).fill(username)
    await page
      .getByRole('main')
      .locator('input[type=password]')
      .fill(process.env.ARGOS_E2E_PASSWORD!)
    await page.getByRole('button', { name: /^(sign in|entrar)$/i }).click()
    await expect(page).toHaveURL((url) => url.origin === dashboardOrigin && !url.hash)
  } catch {
    // O erro bruto do navegador pode incluir parâmetros OIDC ou valores de fill().
    throw new Error('A autenticação pelo formulário do Keycloak não foi concluída.')
  }
}
