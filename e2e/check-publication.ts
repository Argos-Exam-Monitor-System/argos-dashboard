import { readFile, readdir } from 'node:fs/promises'
import { containsAuthenticationData, safeTrace } from './evidence.ts'

function screenshotHasOnlyImageData(bytes: Buffer) {
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return false
  const allowed = [
    'IHDR',
    'PLTE',
    'IDAT',
    'IEND',
    'tRNS',
    'sRGB',
    'iCCP',
    'gAMA',
    'cHRM',
    'sBIT',
    'pHYs',
  ]
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(offset)
    const type = bytes.toString('ascii', offset + 4, offset + 8)
    if (!allowed.includes(type)) return false
    offset += 12 + size
    if (type === 'IEND') return offset === bytes.length
  }
  return false
}

const output = new URL('../e2e-results/publication/', import.meta.url)
const files = await readdir(output, { withFileTypes: true })
const secrets = new Set<string>()
if (!files.some((file) => file.name === 'index.html')) {
  throw new Error('Relatório HTML da T53 ausente.')
}

for (const file of files) {
  if (!file.isFile() || !/^(index\.html|\d+-(trace\.zip|tela\.png))$/.test(file.name)) {
    throw new Error('Arquivo fora da lista de evidências publicáveis.')
  }
  const bytes = await readFile(new URL(file.name, output))
  if (
    (file.name.endsWith('.zip') && !safeTrace(bytes, secrets)) ||
    (file.name.endsWith('.png') && !screenshotHasOnlyImageData(bytes)) ||
    (file.name === 'index.html' && containsAuthenticationData(bytes.toString('utf-8'), secrets))
  ) {
    throw new Error('Evidência recusada pela auditoria de publicação.')
  }
}
console.log(`Auditoria de publicação da T53 aprovada · ${files.length} arquivo(s)`)
