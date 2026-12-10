import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'

export function ResourcePager({
  page,
  total,
  onPage,
  label,
  className,
}: {
  page: number
  total: number
  onPage: (page: number) => void
  label: string
  className?: string
}) {
  if (total <= 1 && page === 0) return null
  return (
    <nav className={className ? `session-pager ${className}` : 'session-pager'} aria-label={label}>
      <button
        type="button"
        aria-label="Página anterior"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        <InterfaceIcon name="previous" />
      </button>
      <span>
        Página {page + 1} de {Math.max(1, total)}
      </span>
      <button
        type="button"
        aria-label="Próxima página"
        disabled={page + 1 >= total}
        onClick={() => onPage(page + 1)}
      >
        <InterfaceIcon name="next" />
      </button>
    </nav>
  )
}
