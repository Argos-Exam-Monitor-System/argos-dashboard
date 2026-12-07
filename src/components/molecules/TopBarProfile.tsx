import { Avatar } from '@/components/atoms/Avatar'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { session, useSessionClaims } from '@/features/auth/session'

export function TopBarProfile() {
  const claims = useSessionClaims()
  const roles = claims?.realm_access?.roles ?? []
  const name: string = claims?.name || claims?.preferred_username || 'Conta autenticada'
  const role = roles.includes('coordenador')
    ? 'Coordenador'
    : roles.includes('professor')
      ? 'Professor'
      : roles.includes('participante')
        ? 'Participante'
        : ''
  const words = name.trim().split(/\s+/)
  const initials = (
    words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')
  ).toUpperCase()
  return (
    <div className="topbar-profile" role="group" aria-label="Perfil">
      <span className="profile-identity">
        <span>{name}</span>
        <span className="profile-role">{role}</span>
      </span>
      <Avatar initials={initials} />
      <button className="profile-exit" type="button" onClick={() => void session.logout()}>
        <InterfaceIcon name="exit" />
        Sair
      </button>
    </div>
  )
}
