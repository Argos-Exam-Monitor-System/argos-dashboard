import { act, renderHook } from '@testing-library/react'
import { useReports } from '@/services/useReports'
import { listReports, requestReport, type Report } from '@/services/reports'

vi.mock('@/services/reports', async (original) => ({
  ...(await original<typeof import('@/services/reports')>()),
  listReports: vi.fn(),
  requestReport: vi.fn(),
}))

const list = vi.mocked(listReports)
const request = vi.mocked(requestReport)
const entry: Report = {
  id: 'pdf-1',
  session_id: 's1',
  requested_by: 'docente',
  requested_at: '2026-12-01T10:00:00Z',
  type: 'general',
  status: 'pending',
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('relatórios da sessão', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    list.mockReset()
    request.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('CT-065 · recupera pendências e atualiza os estados sem sobrepor consultas', async () => {
    const processing = deferred<Report[]>()
    list
      .mockResolvedValueOnce([entry])
      .mockReturnValueOnce(processing.promise)
      .mockResolvedValueOnce([{ ...entry, status: 'ready' }])
    const { result } = renderHook(() => useReports('s1'))
    await act(async () => {})
    expect(result.current.reports).toEqual([entry])
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(list).toHaveBeenCalledTimes(2)
    await act(async () => processing.resolve([{ ...entry, status: 'processing' }]))
    expect(result.current.reports?.[0].status).toBe('processing')
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    expect(result.current.reports?.[0].status).toBe('ready')
    await act(async () => vi.advanceTimersByTimeAsync(9000))
    expect(list).toHaveBeenCalledTimes(3)
  })

  it('aborta a consulta antiga e ignora sua resposta ao trocar de sessão', async () => {
    const stale = deferred<Report[]>()
    list.mockReturnValueOnce(stale.promise).mockResolvedValue([])
    const previous = renderHook(() => useReports('s1'))
    const signal = list.mock.calls[0][1]
    previous.unmount()
    const current = renderHook(() => useReports('s2'))
    await act(async () => stale.resolve([entry]))
    expect(signal.aborted).toBe(true)
    expect(current.result.current.reports).toEqual([])
  })

  it('CT-063, CT-064 · envia os dois payloads e nunca repete um POST ambíguo', async () => {
    const response = deferred<Report>()
    const failed = { ...entry, status: 'failed' } as const
    list
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([failed])
      .mockRejectedValue(new Error('REST indisponível'))
    request.mockReturnValueOnce(response.promise).mockRejectedValue(new Error('Resposta perdida'))
    const { result } = renderHook(() => useReports('s1'))
    await act(async () => {})
    await act(async () => {
      void result.current.submit({ type: 'general' })
      void result.current.submit({ type: 'general' })
    })
    expect(request).toHaveBeenCalledExactlyOnceWith(
      's1',
      { type: 'general' },
      expect.any(AbortSignal),
    )
    await act(async () => response.resolve(entry))
    expect(result.current.reports?.[0].status).toBe('failed')
    await act(async () => result.current.submit({ type: 'individual', participation_id: 'p1' }))
    expect(request).toHaveBeenLastCalledWith(
      's1',
      { type: 'individual', participation_id: 'p1' },
      expect.any(AbortSignal),
    )
    await act(async () => vi.advanceTimersByTimeAsync(15000))
    expect(request).toHaveBeenCalledTimes(2)
    expect(result.current.reports?.[0].status).toBe('failed')
    expect(result.current.requestError).toBeInstanceOf(Error)
  })

  it('mantém o estado em caso de erro transitório e preserva o terminal após resposta antiga', async () => {
    list
      .mockResolvedValueOnce([entry])
      .mockRejectedValueOnce(new Error('REST indisponível'))
      .mockResolvedValueOnce([{ ...entry, status: 'ready' }])
      .mockResolvedValueOnce([entry])
    const { result } = renderHook(() => useReports('s1'))
    await act(async () => {})
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.reports?.[0].status).toBe('pending')
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    await act(async () => result.current.reload())
    expect(result.current.reports?.[0].status).toBe('ready')
  })

  it('preserva a falha anterior ao aceitar uma nova solicitação', async () => {
    const failed: Report = { ...entry, status: 'failed' }
    const previousList = [failed]
    const retry: Report = {
      ...entry,
      id: 'pdf-2',
      requested_at: '2026-12-01T10:05:00Z',
    }
    list.mockResolvedValue(previousList)
    request.mockResolvedValue(retry)
    const { result } = renderHook(() => useReports('s1'))
    await act(async () => {})
    expect(result.current.reports).toEqual(previousList)
    await act(async () => result.current.submit({ type: 'general' }))
    expect(result.current.reports).toEqual([retry, failed])
  })
})
