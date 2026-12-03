import type { KeycloakTokenParsed } from 'keycloak-js'

export const sessionPath = '/sessoes'
export const deniedPath = '/acesso-negado'

export const dashboardRoutes = [
  { path: sessionPath, label: 'Sessões', title: 'Minhas sessões' },
  { path: '/presets', label: 'Presets', title: 'Presets' },
  { path: '/relatorios', label: 'Relatórios', title: 'Relatórios' },
  {
    path: '/coordenacao',
    label: 'Coordenação',
    title: 'Histórico institucional',
    coordinatorOnly: true,
  },
  { path: '/sessoes/espera', title: 'Sala de espera' },
  { path: '/sessoes/ao-vivo', title: 'Sessão ao vivo' },
  { path: '/sessoes/previa', title: 'Prévia' },
]

export function canAccess(claims: KeycloakTokenParsed | undefined, coordinatorOnly = false) {
  const roles = claims?.realm_access?.roles ?? []
  return roles.includes('coordenador') || (!coordinatorOnly && roles.includes('professor'))
}

export function landingPath(claims: KeycloakTokenParsed | undefined) {
  return canAccess(claims) ? sessionPath : deniedPath
}
