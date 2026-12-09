export function ResourcePager({
  page,
  total,
  onPage,
  label,
}: {
  page: number
  total: number
  onPage: (page: number) => void
  label: string
}) {
  if (total <= 1 && page === 0) return null
  return (
    <nav className="session-pager" aria-label={label}>
      <button
        type="button"
        aria-label="Página anterior"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        ‹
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
        ›
      </button>
    </nav>
  )
}
