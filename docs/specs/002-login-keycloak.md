# Issue 2 · Login do dashboard com Keycloak e PKCE

[Issue #2](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/2)

## Objetivo

Autenticar o aplicador no dashboard pelo Keycloak, proteger as rotas internas e
usar o access token nas chamadas autorizadas à API Spring.

## Etapa 4 · Autenticação no frontend

- Integrar `keycloak-js` ao React Router existente. Usar o client público
  `argos-dashboard`, no realm `argos-dev`, com Authorization Code e PKCE `S256`.
- Ao abrir uma rota do dashboard sem sessão, iniciar automaticamente o fluxo
  de autorização do Keycloak. O realm fornece a tela e as opções de login.
- Aproveitar a sessão SSO existente quando disponível. Usar o retorno cadastrado
  em `/sessoes` e restaurar a rota solicitada com parâmetros e fragmento antes
  de montar o roteador. Guardar a rota no armazenamento da aba e os tokens em
  memória. A raiz e `/login` levam usuários autenticados a `/sessoes` ou
  `/acesso-negado`, conforme o papel.
- A ação **Sair** encerra a sessão no Keycloak. O retorno cadastrado em
  `/login` confirma a saída. A aba só inicia outro acesso quando o usuário
  clicar em **Entrar novamente**, mesmo que a sessão no SUAP continue ativa.
- Quando a renovação do token falhar, limpar a sessão, informar a expiração
  e oferecer a opção de entrar novamente. Se houver falha no fluxo de login,
  mostrar uma mensagem com opção de tentar novamente.

## Configuração local

| Parâmetro                 | Valor de desenvolvimento               |
| ------------------------- | -------------------------------------- |
| `VITE_KEYCLOAK_URL`       | `http://localhost:8081`                |
| `VITE_KEYCLOAK_REALM`     | `argos-dev`                            |
| `VITE_KEYCLOAK_CLIENT_ID` | `argos-dashboard`                      |
| Retorno após login        | `http://localhost:5173/sessoes`        |
| Retorno após logout       | `http://localhost:5173/login`          |
| Web Origin                | `http://localhost:5173`                |
| Conta de teste            | `professor-a`, com o papel `professor` |

Documentar os valores públicos em `.env.example` e autorizar os retornos nos
campos correspondentes do client no Keycloak. Manter os tokens em memória e
credenciais fora do código e das variáveis `VITE_*`. A integração com o SUAP
segue a configuração do Keycloak de cada ambiente.

## Integração com a API Spring

Quando o endpoint protegido da
[issue #3 do backend](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/3)
estiver disponível, usar o cliente HTTP existente e manter a URL da API
configurável por `VITE_API_BASE_URL`. Enviar `Authorization: Bearer <access_token>`
somente nas chamadas autenticadas à API configurada, com um token válido.
Validar a chamada contra o endpoint real para concluir a issue #2.

## Critérios de aceite

- [ ] Sem sessão, abrir `/login` ou `/sessoes` leva direto ao Keycloak.
- [ ] Autenticar pelo tema do Keycloak local a partir de `/login` abre `/sessoes`.
- [ ] Abrir ou recarregar uma rota direta preserva seu endereço completo e
      reaproveita uma sessão SSO válida.
- [ ] Clicar em **Sair** encerra a sessão e aguarda uma ação para entrar novamente,
      inclusive após recarregar ou acessar outra rota na mesma aba.
- [ ] Uma sessão expirada ou falha no acesso apresenta uma mensagem e uma opção
      de recuperação.
- [ ] `npm run build`, `npm run lint`, `npm run format:check` e `npm test` passam.
- [ ] Uma chamada real ao endpoint protegido do Spring funciona com o access
      token do aplicador. Este critério depende da entrega do backend.
