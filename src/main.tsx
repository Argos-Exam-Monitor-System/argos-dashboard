import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { restoreLiveReturnPath, session } from '@/features/auth/session'
import { sessionPath } from '@/routes/dashboard'
import { routes } from '@/routes'

async function startDashboard() {
  const root = createRoot(document.getElementById('root')!)
  root.render(
    <main className="login-loading">
      <EstadoConsulta estado="carregando" mensagem="Verificando sessão…" />
    </main>,
  )

  // O adaptador processa e remove o retorno OIDC antes de o roteador ler a URL.
  await session.initialize()
  if (
    session.getStatus() === 'authenticated' &&
    window.location.pathname === sessionPath &&
    callback.has('code')
  ) {
    restoreLiveReturnPath()
  }
  window.addEventListener('pageshow', (event) => {
    // Uma página restaurada pelo histórico pode conter uma sessão já encerrada.
    if (event.persisted) window.location.reload()
  })
  root.render(
    <StrictMode>
      <RouterProvider router={createBrowserRouter(routes)} />
    </StrictMode>,
  )
}

const callback = new URLSearchParams(window.location.hash.slice(1))
if (
  window.parent !== window &&
  window.location.pathname === sessionPath &&
  callback.has('state') &&
  (callback.has('code') || callback.has('error'))
) {
  // A verificação silenciosa usa o mesmo retorno cadastrado para o login.
  window.parent.postMessage(window.location.href, window.location.origin)
} else {
  void startDashboard()
}
