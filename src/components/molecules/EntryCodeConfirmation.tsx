export function EntryCodeConfirmation({
  confirmLabel = 'Confirmar troca',
  busy,
  disabled = busy,
  onConfirm,
  onCancel,
}: {
  confirmLabel?: string
  busy: boolean
  disabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <>
      <p>O código anterior perde a validade assim que o novo for gerado.</p>
      <div className="t17-actions">
        <button type="button" className="login-action" disabled={disabled} onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button type="button" className="t17-secondary" disabled={busy} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </>
  )
}
