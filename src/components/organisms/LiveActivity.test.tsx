import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LiveActivity } from '@/components/organisms/LiveActivity'
import { makeMockServer } from '@/features/live/mock'
import type { LiveEvent } from '@/features/live/model'

async function renderEvent(fields: Partial<LiveEvent>) {
  const source = makeMockServer().source(['professor'], true)
  const snapshot = await source.load(new AbortController().signal)
  const gap = snapshot.events.find(({ type }) => type === 'event_chain_broken')!
  render(
    <LiveActivity
      snapshot={{ ...snapshot, events: [{ ...gap, ...fields }] }}
      source={source}
      exits={new Map()}
      now={Date.now()}
      canReview={false}
      busy={false}
      review={vi.fn()}
    />,
  )
  return within(screen.getByRole('region', { name: 'Detalhes do evento' }))
}

describe('Detalhes do evento de monitoramento', () => {
  it.each([
    ['invalid_hmac', 'Assinatura de integridade inválida'],
    ['sequence_gap', 'Lacuna na sequência de eventos'],
    ['sequence_reused', 'Número de sequência reutilizado'],
    ['sequence_regressed', 'Número de sequência informado regrediu'],
  ])('mostra o motivo %s junto à descrição original', async (reason, label) => {
    const details = await renderEvent({ data: { reason, description: 'Descrição existente.' } })
    expect(details.getByText(label)).toBeVisible()
    expect(details.getByText('Descrição existente.')).toBeVisible()
  })

  it('evita duplicar o motivo quando ele já aparece na descrição', async () => {
    const label = 'Lacuna na sequência de eventos'
    const details = await renderEvent({ data: { reason: 'sequence_gap', description: label } })
    expect(details.getByText(label)).toBeVisible()
    expect(details.getByText('Motivo de integridade')).toBeVisible()
  })

  it.each([undefined, { code: 'sequence_gap' }])(
    'preserva o detalhe quando o motivo é %j',
    async (reason) => {
      const details = await renderEvent({ data: { reason } })
      expect(
        details.getByRole('heading', { name: 'Quebra da cadeia de integridade dos eventos' }),
      ).toBeVisible()
      expect(details.queryByText('Motivo de integridade')).toBeNull()
    },
  )

  it('mostra o código de um motivo desconhecido como texto', async () => {
    const reason = '<strong>motivo_futuro</strong>'
    const details = await renderEvent({ data: { reason } })
    expect(details.getByText(/Motivo não reconhecido/)).toBeVisible()
    expect(details.getByText(reason, { selector: 'code' })).toBeVisible()
  })

  it('mostra o código de um tipo desconhecido somente nos detalhes', async () => {
    const type = '<strong>evento_futuro</strong>'
    const details = await renderEvent({ type, data: { reason: 'invalid_hmac' } })
    const title = 'Tipo de evento não reconhecido'
    const timeline = within(screen.getByRole('region', { name: 'Linha do tempo' }))
    expect(timeline.getByRole('button', { name: new RegExp(title) })).toBeVisible()
    expect(timeline.queryByText(type)).toBeNull()
    expect(details.getByRole('heading', { name: title })).toBeVisible()
    expect(details.getByText(type, { selector: 'code' })).toBeVisible()
    expect(details.queryByText('Motivo de integridade')).toBeNull()
  })
})

it('amplia o mesmo print e mantém o modal aberto quando chega um evento mais recente', async () => {
  const imageUrl = 'blob:print-do-evento'
  const createObjectURL = vi.fn(() => imageUrl)
  const revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }))
  try {
    const source = makeMockServer().source(['professor'], true)
    const snapshot = await source.load(new AbortController().signal)
    const evidence = { id: 'print', sha256: 'a'.repeat(64), status: 'received_late' as const }
    const event = { ...snapshot.events[0], id: 'evento-com-print', evidence }
    const fetchEvidence = vi
      .spyOn(source, 'evidence')
      .mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }))
    const view = (events: LiveEvent[]) => (
      <LiveActivity
        snapshot={{ ...snapshot, events }}
        source={source}
        exits={new Map()}
        now={Date.now()}
        canReview={false}
        busy={false}
        review={vi.fn()}
      />
    )
    const { rerender, unmount } = render(view([event]))
    const user = userEvent.setup()
    const preview = await screen.findByRole('button', { name: 'Ampliar print' })
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { hidden: true })
    dialog.showModal = () => {
      dialog.open = true
    }
    dialog.close = () => {
      dialog.open = false
    }

    await user.click(preview)
    const modal = within(screen.getByRole('dialog', { name: 'Print do evento' }))
    const close = modal.getByRole('button', { name: 'Fechar print' })
    expect(close).toHaveFocus()
    expect(close.textContent).toBe('')
    expect(modal.getAllByRole('button')).toEqual([close])
    expect(preview.querySelector('img')).toHaveAttribute('src', imageUrl)
    expect(modal.getByRole('img')).toHaveAttribute('src', imageUrl)

    rerender(
      view([
        event,
        { ...event, id: 'mais-recente', received_at: '2099-12-10T12:00:00Z', evidence: undefined },
      ]),
    )
    expect(screen.getByRole('dialog', { name: 'Print do evento' })).toBe(dialog)
    await user.click(close)
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(preview)
    expect(modal.getByRole('img')).toHaveAttribute('src', imageUrl)
    expect(fetchEvidence).toHaveBeenCalledExactlyOnceWith(evidence.id, expect.any(AbortSignal))
    expect(createObjectURL).toHaveBeenCalledOnce()
    unmount()
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(imageUrl)
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each(['pending', 'not_received', 'inconsistent'] as const)(
  'mantém a ampliação indisponível para evidência %s',
  async (status) => {
    const details = await renderEvent({ evidence: { id: 'print', sha256: 'a'.repeat(64), status } })
    expect(details.queryByRole('button', { name: 'Ampliar print' })).toBeNull()
    expect(details.queryByRole('dialog', { hidden: true })).toBeNull()
  },
)

it('mantém a lista de eventos acessível por teclado sem cortar os itens antigos', async () => {
  const source = makeMockServer().source(['professor'], true)
  const snapshot = await source.load(new AbortController().signal)
  const events = Array.from({ length: 30 }, (_, index) => ({
    ...snapshot.events[0],
    id: `evento-${index}`,
    sequence: index,
    evidence: undefined,
    data: { description: `Ocorrência ${index}` },
  }))
  render(
    <LiveActivity
      snapshot={{ ...snapshot, events }}
      source={source}
      exits={new Map()}
      now={Date.now()}
      canReview={false}
      busy={false}
      review={vi.fn()}
    />,
  )

  const timeline = screen.getByRole('list', { name: 'Eventos da linha do tempo' })
  expect(timeline).toHaveAttribute('tabindex', '0')
  expect(within(timeline).getAllByRole('listitem')).toHaveLength(30)
  const oldest = within(timeline).getAllByRole('button').at(-1)!
  oldest.focus()
  await userEvent.keyboard('{Enter}')
  expect(oldest).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('region', { name: 'Detalhes do evento' })).toHaveTextContent(
    'Ocorrência 0',
  )
})
