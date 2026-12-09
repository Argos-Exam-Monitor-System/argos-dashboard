import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { EstadoConsulta } from '@/components/EstadoConsulta'
import { session } from '@/features/auth/session'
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

void startDashboard()
