export function field(data: FormData, name: string) {
  return String(data.get(name) ?? '').trim() || undefined
}

export function period(data: FormData) {
  const start = field(data, 'from')
  const end = field(data, 'to')
  const from = start ? new Date(start) : undefined
  const to = end ? new Date(end) : undefined
  if (
    (from && !Number.isFinite(+from)) ||
    (to && !Number.isFinite(+to)) ||
    (from && to && from > to)
  ) {
    throw new Error('Informe um período válido. O fim deve ser igual ou posterior ao início.')
  }
  return { from: from?.toISOString(), to: to?.toISOString() }
}
