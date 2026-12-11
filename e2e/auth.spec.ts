import { logoutPath, dashboardOrigin, keycloakOrigin } from './environment.ts'
import { enter, expect, keycloakForm, test } from './fixture.ts'

test('E2E-002 · rota protegida sem autenticação', async ({ page }) => {
  await test.step('Redirecionar para o Keycloak com PKCE', async () => {
    await page.goto('/relatorios')
    await keycloakForm(page)
    await expect(page.getByRole('heading', { name: 'Relatórios' })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toHaveCount(0)
  })
})

test('E2E-003 · participante recebe acesso negado', async ({ page }) => {
  await test.step('Autenticar como participante', async () => {
    await enter(page, 'participante-e2e', '/relatorios')
  })
  await test.step('Conferir a recusa de acesso', async () => {
    await expect(page).toHaveURL(dashboardOrigin + '/acesso-negado')
    await expect(page.getByRole('heading', { name: 'Acesso negado' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Criar sessão' })).toHaveCount(0)
  })
})

test('E2E-005 · logout encerra a sessão no Keycloak', async ({ page, context }) => {
  await test.step('Autenticar como professor', async () => {
    await enter(page, 'professor-e2e')
    await expect(
      page.getByRole('group', { name: 'Perfil' }).getByText('Professor', { exact: true }),
    ).toBeVisible()
  })
  await test.step('Encerrar a sessão e exigir novo login', async () => {
    const logout = page.waitForRequest(
      (request) => request.url() === keycloakOrigin + logoutPath && request.method() === 'POST',
    )
    await page.getByRole('button', { name: 'Sair' }).click()
    await logout
    await keycloakForm(page)

    const direct = await context.newPage()
    await direct.goto('/relatorios')
    await keycloakForm(direct)
    // A nova aba compartilha os cookies SSO e tem o sessionStorage inicial vazio.
    expect(new URL(direct.url()).searchParams.has('prompt')).toBe(false)
    await expect(direct.getByRole('navigation', { name: 'Navegação principal' })).toHaveCount(0)
  })
})
