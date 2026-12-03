import { EstadoConsulta } from '@/components/EstadoConsulta'

export function ResourceError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="resource-error">
      <EstadoConsulta estado="erro" mensagem={message} />
      <button type="button" onClick={retry}>
        Tentar novamente
      </button>
    </div>
  )
}
