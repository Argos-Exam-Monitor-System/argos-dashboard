export function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="page-heading">
      <title>{`${title} | ARGOS Dashboard`}</title>
      <div className="container page-heading-inner">
        <h1>{title}</h1>
        {subtitle && <p className="page-heading-subtitle">{subtitle}</p>}
      </div>
    </header>
  )
}
