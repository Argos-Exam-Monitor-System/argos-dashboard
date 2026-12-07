import { recognitionLabels, type CatalogItem } from '@/services/presets'

const categories = {
  program: 'Programa',
  site: 'Site',
  extension: 'Extensão',
  general_signal: 'Sinal geral',
}

export function CatalogRecognition({ item }: { item: CatalogItem }) {
  const rules = Object.entries(recognitionLabels).flatMap(([key, label]) => {
    const values = item.rules[key as keyof typeof recognitionLabels]
    return values?.length ? [{ key, label, values }] : []
  })

  return (
    <details className="recognition">
      <summary>
        {categories[item.category]} · Como reconhecer {item.name}
      </summary>
      {rules.length ? (
        <dl className="detail-list">
          {rules.map(({ key, label, values }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{values.join(', ')}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>Nenhuma característica informada.</p>
      )}
    </details>
  )
}
