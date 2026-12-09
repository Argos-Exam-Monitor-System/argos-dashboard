import { Navigate, useLocation } from 'react-router-dom'
import argosLogo from '@/assets/argos.svg'
import argosLoginIcon from '@/assets/argos-login-icon.svg'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import {
  session,
  useSessionClaims,
  type SessionStatus,
  useSessionStatus,
} from '@/features/auth/session'
import { isLiveSessionPath, landingPath } from '@/routes/dashboard'

const errors: Partial<Record<SessionStatus, string>> = {
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  unavailable: 'Não foi possível conectar ao serviço de autenticação. Tente novamente.',
  'sign-in-error': 'Não foi possível abrir a página de login. Tente novamente.',
  'sign-out-error': 'Não foi possível encerrar a sessão. Tente novamente.',
}

const retryLabels: Partial<Record<SessionStatus, string>> = {
  unavailable: 'Tentar novamente',
  'sign-in-error': 'Tentar novamente',
  'sign-out-error': 'Tentar sair novamente',
}

export function LoginPage() {
  const status = useSessionStatus()
  const claims = useSessionClaims()
  const { state } = useLocation()

  if (status === 'authenticated') return <Navigate to={landingPath(claims)} replace />

  const isSigningOut = status === 'signing-out'
  const isSigningIn = status === 'signing-in'
  const error = errors[status]

  function handleAction() {
    if (status === 'unavailable') window.location.reload()
    else if (status === 'sign-out-error') void session.logout()
    else if (isLiveSessionPath(state?.liveReturnPath)) void session.login(state.liveReturnPath)
    else void session.login()
  }

  return (
    <main className="login-layout">
      <title>Entrar | ARGOS Dashboard</title>
      <section className="login-intro" aria-label="Sobre o ARGOS">
        <img className="login-brand" src={argosLogo} alt="ARGOS" />
        <div className="login-intro-copy">
          <p>Cem olhos sobre cada prova.</p>
          <p>
            Acompanhe a turma durante a avaliação presencial. O ARGOS registra o que importa e deixa
            a decisão com você.
          </p>
        </div>
        <p className="login-caption">Monitora só durante a sessão autorizada.</p>
      </section>
      <section className="login-panel" aria-labelledby="login-heading">
        <div className="login-content">
          <img src={argosLoginIcon} width={64} height={64} alt="" />
          <h1 id="login-heading">Entrar</h1>
          <p>Para professores e coordenadores.</p>
          {error && <EstadoConsulta estado="erro" mensagem={error} />}
          {isSigningIn && (
            <EstadoConsulta estado="carregando" mensagem="Abrindo a página de login…" />
          )}
          {isSigningOut ? (
            <EstadoConsulta estado="carregando" mensagem="Encerrando sessão…" />
          ) : (
            <button
              className="login-action"
              type="button"
              disabled={isSigningIn}
              onClick={handleAction}
            >
              {retryLabels[status] ?? 'Entrar'}
            </button>
          )}
          <p className="login-helper">
            Você vai para a página de login e volta para cá já autenticado. O ARGOS não vê nem
            guarda sua senha.
          </p>
        </div>
      </section>
    </main>
  )
}
