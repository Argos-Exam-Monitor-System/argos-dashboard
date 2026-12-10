# ARGOS Dashboard

Dashboard web para professores e coordenadores acompanharem sessões de avaliação do ARGOS.
O frontend usa React, TypeScript e Vite. O acesso abre diretamente o login do Keycloak.

A fonte de verdade do projeto (escopo, requisitos, registro de decisões,
contratos comuns, arquitetura, modelo de dados e testes) está em
[argos-infra/docs/project](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project)
e vale sobre qualquer documento deste repositório, issue ou cópia no Drive
(`0312-Q15`). Antes de implementar, leia o
[registro de decisões](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/decisoes.md),
os [contratos comuns](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/contratos/README.md)
e o [glossário](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/project/glossario.md).

## Pré-requisitos

- Node.js 22.12+ e npm.
- Keycloak configurado para desenvolvimento. Localmente, use o Keycloak do
  [`argos-infra`](https://github.com/Argos-Exam-Monitor-System/argos-infra)
  (Docker Compose).
- Opcional: o [`argos-backend`](https://github.com/Argos-Exam-Monitor-System/argos-backend)
  em `http://localhost:8080` para chamadas à API.

## Como rodar

Na raiz do repositório, instale as dependências e crie o arquivo `.env`:

```bash
npm ci
cp .env.example .env
```

No PowerShell, use `Copy-Item .env.example .env` para copiar o arquivo.

Configure o Keycloak conforme a seção abaixo. Depois, inicie o frontend:

```bash
npm run dev
```

Abra [http://localhost:5173/login](http://localhost:5173/login).
Use o endereço `localhost:5173` para corresponder à origem e às URLs
cadastradas no client do Keycloak.

## Keycloak local

O Keycloak local é o do repositório
[`argos-infra`](https://github.com/Argos-Exam-Monitor-System/argos-infra), que
também sobe PostgreSQL, RabbitMQ e MinIO. Clone-o ao lado deste repositório e,
na raiz dele, siga o README da infra:

```bash
cp .env.example .env
# Edite .env e substitua as senhas de exemplo.
docker compose up -d --build
```

O Keycloak fica em `http://localhost:8081` (`KEYCLOAK_PORT` do `.env` da
infra). A porta `8080` é usada pelo `argos-backend`; por isso não suba um
Keycloak avulso nela.

O Compose importa o realm `argos-dev` e o client público `argos-dashboard`.
O tema de login ARGOS é configurado no realm. Para um realm já importado, siga
as [instruções do argos-infra para ativar o tema](https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/tema-login-keycloak.md).
Use as contas de desenvolvimento da infra e a senha fictícia configurada no
`.env` da infra. O dashboard lê `realm_access.roles`. Professor e coordenador
entram em Sessões. O coordenador também tem acesso a Coordenação. O participante
recebe Acesso negado e pode sair.

## Variáveis de ambiente

Veja o arquivo [`.env.example`](.env.example).

| Variável                  | Uso                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `VITE_KEYCLOAK_URL`       | URL do Keycloak. Localmente, `http://localhost:8081`.                                                                  |
| `VITE_KEYCLOAK_REALM`     | Realm `argos-dev`.                                                                                                     |
| `VITE_KEYCLOAK_CLIENT_ID` | Client público `argos-dashboard`.                                                                                      |
| `VITE_API_BASE_URL`       | URL da API Spring. Localmente, `http://localhost:8080`.                                                                |
| `VITE_DATA_SOURCE`        | `mock` (padrão) usa dados de demonstração em memória por identidade. `api` usa o backend. Ambos exigem login Keycloak. |
| `VITE_APP_NAME`           | Nome da aplicação.                                                                                                     |

Em desenvolvimento, o Vite encaminha `/api/v1` para `VITE_API_BASE_URL`.
Em produção, o Axios usa a URL configurada diretamente. Reinicie o servidor de
desenvolvimento após alterar o modo.

As variáveis `VITE_*` são públicas. Mantenha senhas e tokens fora do `.env`
do frontend e do repositório.

## Como testar o login

1. Em uma janela anônima, abra `/login` ou `/sessoes`. O navegador deve abrir
   automaticamente o login do Keycloak com o tema ARGOS.
2. No Keycloak local, selecione **Entrar com email e senha** e use a conta
   `professor-a`. O navegador deve voltar para `/sessoes`.
3. Abra `/relatorios?sessao=exemplo#pedidos` em uma nova aba. A sessão SSO deve
   permitir o acesso e preservar o endereço completo.
4. Clique em **Sair**. O Keycloak retorna a `/login` e o dashboard confirma a
   saída. A aba permanece desconectada até você clicar em **Entrar novamente**,
   inclusive se houver uma sessão ativa no SUAP.

## Scripts

| Comando                | O que faz                             |
| ---------------------- | ------------------------------------- |
| `npm run dev`          | Inicia o servidor de desenvolvimento. |
| `npm run build`        | Gera a versão de produção.            |
| `npm run lint`         | Verifica o código com ESLint.         |
| `npm run format`       | Formata o código com Prettier.        |
| `npm run format:check` | Confere a formatação.                 |
| `npm test`             | Executa os testes.                    |

## Estrutura de pastas

- `src/pages/` e `src/routes/` contêm as páginas e a configuração das rotas.
- `src/components/` e `src/layouts/` contêm a interface compartilhada.
- `src/config/` e `src/services/` contêm a configuração de ambiente e o cliente HTTP.
- `docs/specs/` contém as especificações das issues.

Use o alias `@/` para importar a partir de `src/`, como em
`import { env } from '@/config/env'`.

## Integrações pendentes

O login local pode ser testado com o dashboard e o Keycloak. A
[issue #2 do dashboard](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/2)
também exige validar uma chamada autenticada ao endpoint protegido da
[issue #3 do backend](https://github.com/Argos-Exam-Monitor-System/argos-backend/issues/3).
O login institucional pelo SUAP fica para uma etapa própria.
