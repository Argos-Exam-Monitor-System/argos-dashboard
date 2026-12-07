import type { ReactNode } from 'react'

export function PageHeading({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children?: ReactNode
}) {
  return (
    <header className="page-heading">
      <title>{`${title} | ARGOS Dashboard`}</title>
      <div className={`container page-heading-inner${children ? ' page-heading-with-aside' : ''}`}>
        <div>
          <h1>{title}</h1>
          {subtitle && <p className="page-heading-subtitle">{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  )
}
