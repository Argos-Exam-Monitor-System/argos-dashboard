import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type {
  FullResult,
  Reporter,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter'

type Scenario = {
  title: string
  status: TestResult['status']
  elapsed: string
  failedPhase?: string
  attachments: TestResult['attachments']
}

export default class JourneyReporter implements Reporter {
  private scenarios: Scenario[] = []
  private startupError = false
  private output = path.resolve('e2e-results/publication')

  onError() {
    this.startupError = true
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const phases = (steps: TestStep[]): TestStep[] =>
      steps.flatMap((step) => (step.category === 'test.step' ? [step, ...phases(step.steps)] : []))
    const failedPhase = phases(result.steps)
      .filter((step) => step.error)
      .at(-1)?.title
    const elapsed = `${(result.duration / 1000).toFixed(1)} s`
    const detail = failedPhase ? ` · etapa: ${failedPhase}` : ''
    console.log(`${result.status} · ${test.title} · ${elapsed}${detail}`)
    this.scenarios.push({
      title: test.title,
      status: result.status,
      elapsed,
      failedPhase,
      attachments: result.attachments,
    })
  }

  async onEnd(result: FullResult) {
    await mkdir(this.output, { recursive: true })
    const rows = await Promise.all(
      this.scenarios.map((scenario, index) => this.row(scenario, index + 1)),
    )
    const note = this.startupError
      ? '<p>Falha na preparação ou no encerramento do ambiente E2E.</p>'
      : ''
    const report = `<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><title>ARGOS · T53</title>
<style>body{font:1rem system-ui;margin:2rem}th,td{padding:.6rem;text-align:left;border-bottom:1px solid #ddd}</style>
<h1>ARGOS · Playwright no fluxo do professor</h1>
<p>Resultado: ${result.status} · ${(result.duration / 1000).toFixed(1)} s</p>
${note}
<table><thead><tr><th>Cenário</th><th>Resultado</th><th>Duração</th><th>Etapa da falha</th><th>Evidências</th></tr></thead>
<tbody>${rows.join('\n')}</tbody></table></html>`
    await writeFile(path.join(this.output, 'index.html'), report)
    console.log(`T53 · ${result.status} · e2e-results/publication/index.html`)
  }

  private async row(scenario: Scenario, index: number) {
    const links: string[] = []
    for (const item of scenario.attachments) {
      const isTrace = item.name === 'trace-verificado' && item.contentType === 'application/zip'
      const isScreenshot = item.name === 'tela-da-jornada' && item.contentType === 'image/png'
      if (!isTrace && !isScreenshot) continue
      const file = `${index}-${isTrace ? 'trace.zip' : 'tela.png'}`
      const destination = path.join(this.output, file)
      if (item.body) await writeFile(destination, item.body)
      else if (item.path) await copyFile(item.path, destination)
      else continue
      links.push(`<a href="${file}">${isTrace ? 'Trace verificado' : 'Captura de tela'}</a>`)
    }
    // O HTML usa apenas títulos e fases estáticos. Erros, URLs e parâmetros brutos ficam fora.
    return `<tr><td>${escapeHtml(scenario.title)}</td><td>${scenario.status}</td><td>${scenario.elapsed}</td><td>${escapeHtml(scenario.failedPhase ?? '')}</td><td>${links.join(' · ')}</td></tr>`
  }
}

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}
