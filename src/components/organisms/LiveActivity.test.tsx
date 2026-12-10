import { render, screen, within } from '@testing-library/react'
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
