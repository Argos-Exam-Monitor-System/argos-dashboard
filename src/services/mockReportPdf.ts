import { PDFDocument, StandardFonts } from 'pdf-lib'
import type { Report } from './reports'

export async function syntheticReport(report: Report) {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const type = report.type === 'general' ? 'geral' : 'individual'
  const title = `ARGOS | Relatório ${type} de demonstração`
  pdf.setTitle(title)
  pdf.setSubject(
    JSON.stringify({
      type: report.type,
      session_id: report.session_id,
      report_id: report.id,
      ...(report.type === 'individual' ? { participation_id: report.participation_id } : {}),
    }),
  )
  pdf.setCreationDate(new Date(report.requested_at))
  pdf.setModificationDate(new Date(report.requested_at))

  page.drawText(title, { x: 50, y: 775, size: 18, font })
  page.drawText('Documento sintético para demonstração do Dashboard.', {
    x: 50,
    y: 742,
    size: 12,
    font,
  })
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' })
}
