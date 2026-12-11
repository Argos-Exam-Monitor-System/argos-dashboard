import { build, preview } from 'vite'
import { clientId, dashboardHost, dashboardPort, keycloakOrigin, realm } from './environment.ts'

for (const key of Object.keys(process.env)) {
  if (key.startsWith('VITE_')) delete process.env[key]
}

Object.assign(process.env, {
  NODE_ENV: 'production',
  VITE_DATA_SOURCE: 'mock',
  VITE_KEYCLOAK_URL: keycloakOrigin,
  VITE_KEYCLOAK_REALM: realm,
  VITE_KEYCLOAK_CLIENT_ID: clientId,
})

await build({ mode: 'e2e' })
await preview({
  mode: 'e2e',
  preview: {
    host: dashboardHost,
    port: dashboardPort,
    strictPort: true,
    headers: { 'X-Argos-E2E-Run': process.env.ARGOS_E2E_RUN },
  },
})
