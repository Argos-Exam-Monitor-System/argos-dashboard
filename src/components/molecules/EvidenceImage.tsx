import { useEffect, useId, useRef, useState } from 'react'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import type { LiveSource } from '@/features/live/model'
import { errorStatus } from '@/features/live/model'

export function EvidenceImage({
  source,
  id,
  onOpen,
  pending = false,
}: {
  source: LiveSource
  id: string
  onOpen: () => void
  pending?: boolean
}) {
  const [url, setUrl] = useState<string>()
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const headingId = useId()

  useEffect(() => {
    if (pending) return
    const controller = new AbortController()
    let objectUrl: string | undefined
    void source
      .evidence(id, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return
        const status = errorStatus(failure)
        setError(
          status === 403
            ? 'Você não tem acesso ao print.'
            : status === 409
              ? 'O estado da evidência ainda impede a abertura do print.'
              : 'Não foi possível abrir o print pela API.',
        )
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, source, pending])

  function imageFailed() {
    if (dialog.current?.open) dialog.current.close()
    setError('O arquivo recebido não pôde ser exibido.')
  }

  return (
    <div className="live-evidence">
      {error && !pending ? (
        <p role="alert">{error}</p>
      ) : url && !pending ? (
        <>
          <button
            type="button"
            className="live-evidence-preview"
            aria-label="Ampliar captura de tela"
            aria-haspopup="dialog"
            onClick={(event) => {
              event.currentTarget.focus()
              dialog.current?.showModal()
              closeButton.current?.focus()
              onOpen()
            }}
          >
            <img src={url} alt="" onError={imageFailed} />
          </button>
          <dialog className="live-evidence-dialog" ref={dialog} aria-labelledby={headingId}>
            <div className="live-evidence-dialog-bar">
              <h2 id={headingId}>Print do evento</h2>
              <button
                ref={closeButton}
                type="button"
                className="t17-secondary t17-icon live-evidence-close"
                aria-label="Fechar print"
                title="Fechar print"
                onClick={() => dialog.current?.close()}
              >
                <InterfaceIcon name="close" />
              </button>
            </div>
            <img src={url} alt="Captura de tela associada ao evento" onError={imageFailed} />
          </dialog>
        </>
      ) : (
        <div
          className="live-evidence-loading"
          role="status"
          aria-label={pending ? 'Aguardando print' : 'Carregando print'}
        >
          <span className="live-evidence-spinner" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}
