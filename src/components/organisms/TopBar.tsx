import { Link, NavLink } from 'react-router-dom'
import argosLogo from '@/assets/argos.svg'
import { TopBarProfile } from '@/components/molecules/TopBarProfile'
import { useSessionClaims } from '@/features/auth/session'
import {
  canAccess,
  coordinationPath,
  dashboardRoutes,
  landingPath,
  sessionPath,
} from '@/routes/dashboard'

export function TopBar() {
  const claims = useSessionClaims()
  const links = dashboardRoutes.filter(
    (route) => route.label && canAccess(claims, route.coordinatorOnly),
  )
  return (
    <header className="topbar">
      <nav className="container topbar-inner" aria-label="Navegação principal">
        <Link className="brand" to={landingPath(claims)}>
          <img src={argosLogo} alt="ARGOS, início" />
        </Link>
        <div className="topbar-links">
          {links.map(({ path, label }) => (
            <NavLink key={path} to={path} end={path !== sessionPath && path !== coordinationPath}>
              {label}
            </NavLink>
          ))}
        </div>
        <TopBarProfile />
      </nav>
    </header>
  )
}
