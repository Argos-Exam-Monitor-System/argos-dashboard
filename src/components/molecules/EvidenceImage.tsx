import { useEffect, useState } from 'react'
import type { LiveSource } from '@/features/live/model'
import { errorStatus } from '@/features/live/model'

export function EvidenceImage({ source, id }: { source: LiveSource; id: string }) {
  const [url, setUrl] = useState<string>()
  const [error, setError] = useState('')
  useEffect(() => {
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
  }, [id, source])

  return (
    <div className="live-evidence">
      {error ? (
        <p role="alert">{error}</p>
      ) : url ? (
        <img
          src={url}
          alt="Captura de tela associada ao evento"
          onError={() => setError('O arquivo recebido não pôde ser exibido.')}
        />
      ) : (
        <p role="status">Carregando print…</p>
      )}
    </div>
  )
}
