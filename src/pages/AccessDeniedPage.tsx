import { useEffect, useRef } from 'react'
import argosLogo from '@/assets/argos.svg'
import { session } from '@/features/auth/session'
import './AccessDeniedPage.css'

export function AccessDeniedPage() {
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    mainRef.current?.focus()
  }, [])

  return (
    <main
      className="access-denied"
      ref={mainRef}
      tabIndex={-1}
      aria-labelledby="access-denied-heading"
    >
      <title>Acesso negado | ARGOS Dashboard</title>
      <div className="access-denied-content">
        <img className="access-denied-brand" src={argosLogo} alt="ARGOS" />
        <div className="access-denied-card">
          <h1 id="access-denied-heading">Acesso negado</h1>
          <p>O painel do ARGOS é exclusivo para professores e coordenadores.</p>
          <p>
            Para participar de uma avaliação, use o aplicativo ARGOS no computador do laboratório.
          </p>
          <button className="login-action" type="button" onClick={() => void session.logout()}>
            Sair
          </button>
        </div>
      </div>
    </main>
  )
}
