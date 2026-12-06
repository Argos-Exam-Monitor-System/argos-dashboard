import { useEffect, useState } from 'react'

type Result<T> =
  { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'ready'; data: T }

export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [revision, setRevision] = useState(0)
  const [response, setResponse] = useState<{
    load: typeof load
    revision: number
    result: Result<T>
  }>()

  useEffect(() => {
    const controller = new AbortController()
    function finish(result: Result<T>) {
      if (!controller.signal.aborted) setResponse({ load, revision, result })
    }
    void load(controller.signal).then(
      (data) => finish({ status: 'ready', data }),
      (error: unknown) => finish({ status: 'error', error }),
    )
    return () => controller.abort()
  }, [load, revision])

  const result: Result<T> =
    response?.load === load && response.revision === revision
      ? response.result
      : { status: 'loading' }
  return { ...result, reload: () => setRevision((value) => value + 1) }
}
