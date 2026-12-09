import { Link } from 'react-router-dom'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import { historySessionPath, liveSessionPath, reportSessionPath } from '@/routes/dashboard'

const destinations = {
  live: { path: liveSessionPath, label: 'Ao vivo' },
  history: { path: historySessionPath, label: 'Histórico' },
  report: { path: reportSessionPath, label: 'Relatórios' },
} as const

export function SessionLink({
  id,
  destination,
  label,
  accessibleLabel,
}: {
  id: string
  destination: keyof typeof destinations
  label?: string
  accessibleLabel?: string
}) {
  const { path, label: defaultLabel } = destinations[destination]
  return (
    <Link
      className={`workflow-link session-action-link${destination === 'live' ? ' session-live-link' : ''}`}
      to={path(id)}
      aria-label={accessibleLabel}
    >
      {destination !== 'live' && <InterfaceIcon name={destination} />}
      {label ?? defaultLabel}
    </Link>
  )
}
