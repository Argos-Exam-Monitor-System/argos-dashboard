import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import {
  authPath,
  dashboardHost,
  dashboardOrigin,
  issuer,
  keycloakOrigin,
  keycloakPort,
  tokenPath,
} from './environment.ts'

const image =
  'quay.io/keycloak/keycloak:26.8.2@sha256:7e66a96e4739239070aeaf72e4c5decf0f7f682cfc725b9f7ea2b336eaba38b3'
const exec = promisify(execFile)

async function docker(args: string[], timeout = 20_000) {
  const { stdout } = await exec('docker', args, { timeout, windowsHide: true })
  return stdout.trim()
}

async function waitForRealm(id: string) {
  // A primeira subida inclui a inicialização do Quarkus e a importação do realm.
  const deadline = Date.now() + 120_000
  while (Date.now() < deadline) {
    const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
      signal: AbortSignal.timeout(1500),
    }).catch(() => undefined)
    if (response?.ok) {
      const discovery = await response.json()
      if (
        discovery.issuer !== issuer ||
        discovery.authorization_endpoint !== keycloakOrigin + authPath ||
        discovery.token_endpoint !== keycloakOrigin + tokenPath ||
        !discovery.code_challenge_methods_supported?.includes('S256')
      ) {
        throw new Error('Discovery OIDC incompatível com o ambiente E2E.')
      }
      return
    }
    if ((await docker(['inspect', '--format', '{{.State.Running}}', id])) !== 'true') {
      throw new Error('O contêiner do Keycloak terminou durante a inicialização.')
    }
    await delay(750)
  }
  throw new Error('O realm argos-e2e não respondeu dentro de 120 s.')
}

export default async function setup() {
  const run = process.env.ARGOS_E2E_RUN
  const preview = await fetch(dashboardOrigin, { signal: AbortSignal.timeout(3000) })
  if (!run || !preview.ok || preview.headers.get('X-Argos-E2E-Run') !== run) {
    throw new Error('O preview não pertence a esta execução da T53.')
  }

  const realmFile = fileURLToPath(new URL('./argos-e2e-realm.json', import.meta.url))
  process.env.ARGOS_E2E_PASSWORD = randomBytes(24).toString('hex')
  let id: string | undefined

  async function cleanup() {
    try {
      if (id) await docker(['rm', '-f', id])
    } catch {
      throw new Error('Falha ao remover o contêiner desta execução do Keycloak.')
    } finally {
      delete process.env.ARGOS_E2E_PASSWORD
    }
  }

  try {
    id = await docker(
      [
        'create',
        '--name',
        `argos-dashboard-e2e-${run}`,
        '--label',
        `org.argos.dashboard.e2e=${run}`,
        '--publish',
        `${dashboardHost}:${keycloakPort}:8080`,
        '--mount',
        `type=bind,source=${realmFile},target=/opt/keycloak/data/import/argos-e2e-realm.json,readonly`,
        '--env',
        'ARGOS_E2E_PASSWORD',
        image,
        'start-dev',
        '--db=dev-mem',
        '--import-realm',
        `--hostname=${keycloakOrigin}`,
      ],
      180_000,
    )
    await docker(['start', id]).catch(() => {
      throw new Error(
        `Falha ao iniciar o Keycloak na porta ${keycloakPort}. Confira se ela está livre.`,
      )
    })
    await waitForRealm(id)
  } catch (error) {
    await cleanup()
    if (id && error instanceof Error) throw error
    throw new Error(
      'Falha ao criar o contêiner E2E. Confira o daemon Docker e o acesso à imagem do Keycloak.',
      {
        cause: error,
      },
    )
  }
  return cleanup
}
