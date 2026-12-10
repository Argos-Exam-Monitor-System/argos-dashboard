import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { session, type SessionStatus } from '@/features/auth/session'

const errors = {
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  unavailable: 'Não foi possível verificar a sessão. Tente novamente.',
  'sign-in-error': 'Não foi possível concluir o acesso pelo Keycloak. Tente novamente.',
  'sign-out-error': 'Não foi possível encerrar a sessão. Tente novamente.',
}

export function SessionFeedback({ status }: { status: Exclude<SessionStatus, 'authenticated'> }) {
  const { pathname, search, hash } = useLocation()
  const returnPath = pathname + search + hash

  useEffect(() => {
    if (status === 'anonymous') void session.login(returnPath)
  }, [status, returnPath])

  if (status === 'signed-out') {
    return (
      <main className="auth-status">
        <div>
          <p className="panel" role="status">
            Você saiu do ARGOS.
          </p>
          <button
            className="login-action"
            type="button"
            onClick={() => void session.login(returnPath)}
          >
            Entrar novamente
          </button>
        </div>
      </main>
    )
  }

  if (
    status === 'expired' ||
    status === 'unavailable' ||
    status === 'sign-in-error' ||
    status === 'sign-out-error'
  ) {
    function retry() {
      if (status === 'unavailable') window.location.reload()
      else if (status === 'sign-out-error') void session.logout()
      else void session.login(returnPath)
    }

    return (
      <main className="auth-status">
        <div>
          <EstadoConsulta estado="erro" mensagem={errors[status]} />
          <button className="login-action" type="button" onClick={retry}>
            {status === 'expired' ? 'Entrar novamente' : 'Tentar novamente'}
          </button>
        </div>
      </main>
    )
  }

  const message =
    status === 'signing-out'
      ? 'Encerrando sessão…'
      : status === 'checking'
        ? 'Verificando sessão…'
        : 'Abrindo o login do Keycloak…'

  return (
    <main className="auth-status">
      <EstadoConsulta estado="carregando" mensagem={message} />
    </main>
  )
}
