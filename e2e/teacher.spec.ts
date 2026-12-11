import { readFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { dashboardOrigin } from './environment.ts'
import { recordJourney } from './evidence.ts'
import { enter, expect, test } from './fixture.ts'

const title = 'Avaliação E2E do professor'
const student = 'Ana Ribeiro'
const computer = 'LAB-DEMO-07'

// UTC ou UTC-3 garantem pelo menos duas horas até a meia-noite local do formulário.
test.use({ timezoneId: new Date().getUTCHours() >= 22 ? 'America/Fortaleza' : 'UTC' })

async function layout(page: Page) {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(viewport.width)
  }
}

async function openEvidence(page: Page) {
  const detail = page.getByRole('region', { name: 'Detalhes do evento' })
  await detail.getByRole('button', { name: /^Ampliar (?:captura de tela|print)$/ }).click()
  const print = page.getByRole('dialog', { name: 'Print do evento' })
  await expect(print).toBeVisible()
  const image = print.getByRole('img', { name: 'Captura de tela associada ao evento' })
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(640)
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(392)
  const digest = await image.evaluate(async (img: HTMLImageElement) => {
    const jpeg = await fetch(img.src)
    if (jpeg.headers.get('content-type') !== 'image/jpeg') throw new Error('O print não é um JPEG.')
    const bytes = await crypto.subtle.digest('SHA-256', await jpeg.arrayBuffer())
    return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
  })
  await print.getByRole('button', { name: 'Fechar print' }).click()
  return digest
}

async function downloadReport(
  page: Page,
  row: Locator,
  type: 'general' | 'individual',
  sessionId: string,
  participantId?: string,
) {
  const status = row.getByRole('status')
  await expect(status).toHaveText(/Pendente|Processando/)
  await expect(status).toHaveText('Pronto')
  const reportId = await row.getAttribute('data-report-id')
  expect(reportId).toMatch(/^[0-9a-f-]{36}$/i)
  const pending = page.waitForEvent('download')
  await row.getByRole('button', { name: 'Baixar', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe(`demonstracao-${type}-${reportId}.pdf`)
  const file = await download.path()
  const bytes = await readFile(file)
  expect(bytes.length).toBeGreaterThan(0)
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  const pdf = await PDFDocument.load(bytes)
  expect(pdf.getPageCount()).toBe(1)
  expect(JSON.parse(pdf.getSubject() ?? '{}')).toEqual({
    type,
    session_id: sessionId,
    report_id: reportId,
    ...(participantId ? { participation_id: participantId } : {}),
  })
  return reportId
}

test('E2E-001 · professor conduz uma sessão e baixa os dois relatórios', async ({
  page,
  audit,
}, info) => {
  await test.step('Autenticar como professor', async () => {
    await enter(page, 'professor-e2e')
    await expect(
      page.getByRole('group', { name: 'Perfil' }).getByText('Professor', { exact: true }),
    ).toBeVisible()
  })

  await recordJourney(page, info, audit, async () => {
    const id = await test.step('Criar sessão e abrir a Sala de espera', async () => {
      await expect(page.getByRole('heading', { name: 'Minhas sessões' })).toBeVisible()
      const deadline = await page.evaluate(() => {
        const time = new Date(Date.now() + 60 * 60_000)
        return [time.getHours(), time.getMinutes()]
          .map((value) => String(value).padStart(2, '0'))
          .join(':')
      })
      await page.getByLabel('Título da avaliação').fill(title)
      await page.getByLabel('Turma').fill('E2E-01')
      await page.getByLabel('Horário-limite').fill(deadline)
      await page.getByLabel('Descrição (opcional)').fill('Sessão fictícia da T53')
      await page.getByLabel('Preset').selectOption({ label: 'Programação sem IA' })
      await page.getByRole('button', { name: 'Criar sessão' }).click()
      await expect(page.getByText(/Sessão criada\. Código de ingresso:/)).toBeVisible()
      const room = page.getByRole('link', { name: `Abrir sala de espera de ${title}` })
      const href = (await room.getAttribute('href')) ?? ''
      const sessionId = href.match(/^\/sessoes\/([0-9a-f-]{36})\/espera$/i)?.[1]
      expect(sessionId).toBeTruthy()
      await room.click()
      await expect(page).toHaveURL(dashboardOrigin + href)
      await expect(page.getByText(title, { exact: true })).toBeVisible()
      await layout(page)
      return sessionId!
    })

    await test.step('Conferir o computador, aprovar e iniciar', async () => {
      await page.setViewportSize({ width: 390, height: 844 })
      const participant = page
        .getByRole('article')
        .filter({ has: page.getByRole('heading', { name: student }) })
      await expect(participant.getByText('Pendente', { exact: true })).toBeVisible()
      await expect(participant.getByRole('strong').filter({ hasText: computer })).toBeVisible()
      await participant.getByRole('button', { name: 'Ver situação inicial' }).click()
      const environment = page.getByRole('dialog', { name: 'Situação inicial' })
      await expect(environment.getByText(/Assistente de IA/)).toBeVisible()
      await expect(environment.getByText('Editor de texto')).toBeVisible()
      await environment.getByRole('button', { name: 'Fechar situação inicial' }).click()
      await expect(environment).toBeHidden()
      await participant.getByRole('button', { name: `Aprovar ${student}` }).click()
      await expect(participant.getByText('Aprovada', { exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Iniciar sessão com 1 aluno' }).click()
      await page.getByRole('link', { name: 'Acompanhar ao vivo', exact: true }).click()
      await expect(page).toHaveURL(`${dashboardOrigin}/sessoes/${id}/ao-vivo`)
      await expect(page.getByRole('button', { name: /Ana Ribeiro.*Em prova/i })).toBeVisible()
      await expect(page.getByRole('status').filter({ hasText: /^Conectado$/ })).toBeVisible()
      await layout(page)
    })

    const digest =
      await test.step('Habilitar som, receber o alerta, abrir o print e revisar', async () => {
        const received = page.getByRole('list', { name: 'Eventos da linha do tempo' })
        await expect(
          received.getByRole('button', { name: /Alteração do relógio ou fuso horário/ }),
        ).toHaveCount(0)
        const chimes = await page.evaluateHandle(() => {
          let started = 0
          const original = OscillatorNode.prototype.start
          OscillatorNode.prototype.start = function (when?: number) {
            original.call(this, when)
            started += 1
          }
          return { count: () => started }
        })
        await page.getByRole('button', { name: 'Habilitar som dos alertas' }).click()
        await expect(
          page.getByRole('button', { name: 'Desabilitar som dos alertas' }),
        ).toBeVisible()
        await page.getByRole('button', { name: 'Gerar alerta' }).click()
        const event = received.getByRole('button', { name: /Alteração do relógio ou fuso horário/ })
        await expect(event.getByText('Novo alerta', { exact: true })).toBeVisible()
        const openAlerts = page
          .getByText('Alertas abertos', { exact: true })
          .locator('..')
          .getByRole('definition')
        await expect(openAlerts).toHaveText('1')
        await expect.poll(() => chimes.evaluate((probe) => probe.count())).toBe(1)
        await chimes.dispose()
        await page.getByRole('button', { name: 'Alertas', exact: true }).click()
        await event.click()
        const detail = page.getByRole('region', { name: 'Detalhes do evento' })
        await expect(detail.getByText(`${student} · ${computer}`, { exact: false })).toBeVisible()
        const hash = await openEvidence(page)
        await expect(detail.getByText(hash, { exact: true })).toBeVisible()
        await detail.getByRole('button', { name: 'Marcar como analisado' }).click()
        await expect(event.getByText('Analisado', { exact: true })).toBeVisible()
        await expect(openAlerts).toHaveText('0')
        return hash
      })

    await test.step('Encerrar e conferir o mesmo alerta no Histórico', async () => {
      await page.getByRole('button', { name: 'Finalizar sessão' }).click()
      await page.getByRole('button', { name: 'Confirmar encerramento' }).click()
      await expect(page.getByText('Sessão encerrada.', { exact: true })).toBeVisible()
      await page.getByRole('link', { name: 'Voltar para Sessões' }).click()
      const finalizadas = page.getByRole('region', { name: 'Finalizadas' })
      await finalizadas.getByRole('link', { name: `Consultar histórico de ${title}` }).click()
      await expect(page).toHaveURL(`${dashboardOrigin}/sessoes/${id}/historico`)
      const activity = page.getByRole('list', { name: 'Eventos da linha do tempo' })
      const event = activity.getByRole('button', {
        name: /Alteração do relógio ou fuso horário.*Analisado/i,
      })
      await expect(event).toBeVisible()
      await event.click()
      expect(await openEvidence(page)).toBe(digest)
      const participation = page.getByRole('region', { name: 'Participações e computadores' })
      await expect(participation.getByRole('heading', { name: student })).toBeVisible()
      await expect(participation.getByRole('strong').filter({ hasText: computer })).toBeVisible()
      await expect(participation.getByText('Conexão encerrada')).toBeVisible()
      await layout(page)
    })

    await test.step('Pedir e baixar os PDFs geral e individual', async () => {
      await page
        .getByRole('navigation', { name: 'Navegação principal' })
        .getByRole('link', { name: 'Relatórios' })
        .click()
      await page.getByRole('link', { name: new RegExp(title) }).click()
      await expect.poll(() => new URL(page.url()).searchParams.get('sessao')).toBe(id)

      const form = page.getByRole('form', { name: 'Solicitar relatório' })
      const orders = page.getByRole('list', { name: 'Lista de pedidos de relatório' })
      await form.getByRole('button', { name: 'Gerar relatório' }).click()
      const general = orders.getByRole('listitem').filter({ hasText: 'PDF geral' })
      const generalId = await downloadReport(page, general, 'general', id)

      await form.getByLabel('Tipo de PDF').selectOption({ label: 'PDF individual' })
      const selection = form.getByLabel('Participante')
      await selection.selectOption({ label: student })
      const participationId = await selection.inputValue()
      expect(participationId).toMatch(/^[0-9a-f-]{36}$/i)
      await form.getByRole('button', { name: 'Gerar relatório' }).click()
      const individual = orders.getByRole('listitem').filter({ hasText: 'PDF individual' })
      await expect(individual.getByText(new RegExp(student))).toBeVisible()
      expect(await downloadReport(page, individual, 'individual', id, participationId)).not.toBe(
        generalId,
      )
      await layout(page)
    })
  })
})

test('E2E-004 · campos obrigatórios impedem criar sessão', async ({ page, audit }, info) => {
  await test.step('Autenticar como professor', async () => {
    await enter(page, 'professor-e2e')
    await expect(page.getByRole('heading', { name: 'Minhas sessões' })).toBeVisible()
  })
  await recordJourney(page, info, audit, async () => {
    await test.step('Verificar validação de horário-limite e preset', async () => {
      const invalid = 'Sessão inválida T53'
      await page.getByLabel('Título da avaliação').fill(invalid)
      await page.getByLabel('Turma').fill('E2E-02')
      await page.getByRole('button', { name: 'Criar sessão' }).click()
      await expect(page.getByText('Informe o horário-limite.')).toBeVisible()
      await expect(page.getByText('Selecione um preset disponível.')).toBeVisible()
      await expect(page.getByText(/Sessão criada\. Código de ingresso:/)).toHaveCount(0)
      await expect(page.getByText(invalid, { exact: true })).toHaveCount(0)
    })
  })
})
