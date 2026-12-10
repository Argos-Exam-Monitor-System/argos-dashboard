# SPEC 016 — README do Dashboard

## 1. Identificação e objetivo

T43-dashboard · [issue #16](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/16) ·
1 SP. O README deve permitir que uma pessoa que não participou do desenvolvimento configure,
execute e teste o Dashboard, com o Keycloak oficial e a escolha entre demonstração e API.

A base é `origin/develop` em `22114b1`. A `develop` local estava em `cbd09a1`. O trabalho começou
com a árvore limpa, na branch `fix/event-type-labels`, já integrada à base remota.

## 2. Fontes consultadas

- [Documentação central do ARGOS][projeto] em `d021f4a`. Registro de decisões, glossário,
  contratos comuns, identidade, requisitos e Plano de Testes.
- [Guia local][infra-local], [tema do Keycloak][tema], [homologação SUAP][suap] e
  [guia de deploy][deploy] do `argos-infra`. README e configuração oficial do Compose e realm
  na mesma revisão da documentação central.
- [README do argos-backend][backend] em `d440750`, guias dos serviços de
  [Evidências][evidencias] e [Relatórios][relatorios].
- [SPEC 002](002-login-keycloak.md), [SPEC 010](010-papeis-e-sessoes.md),
  [SPEC 011](011-integrar-sessoes-e-preparar-presets-e-espera.md),
  [SPEC 012](012-sessao-ao-vivo.md), [SPEC 014](014-relatorios-historico-coordenacao.md) e
  [SPEC 015](015-teste-de-mutacao.md), além do [registro da T41](../quality/mutation/README.md).
- `AGENTS.md`, README anterior, manifestos e lockfile, configuração do ambiente e do Vite,
  rotas, autenticação, serviços, testes, configuração Stryker, workflows, Dockerfile e Nginx.

As decisões centrais `028-Q-03` e `018-Q-04`/`018-Q-11` citam a recusa ao coordenador. A
interpretação confirmada em 10/12 e registrada nas SPECs 014 e 015 aplica a recusa à sessão
alheia. Na própria sessão, o coordenador mantém as ações de professor conforme a RN-23. O README
descreve essa regra por propriedade e distingue as limitações da prévia.

## 3. Escopo e estrutura

A entrega reúne o [README](../../README.md) e esta SPEC. O README começa com requisitos,
instalação, Keycloak e inicialização. Em seguida detalha autenticação, papéis, variáveis,
demonstração e API, testes, CI/CD, Docker, solução de problemas, arquitetura e referências.
A tarefa exclui mudanças na aplicação, nas dependências, na infraestrutura, nos contratos
e nas suítes de teste.

## 4. Critérios de aceite

- [x] README e AGENTS apontam para `argos-infra/docs/project` como fonte de verdade
      (`0312-Q15`) e usam a terminologia **professor**.
- [x] O README documenta instalação, execução, Keycloak, alternância de dados e testes com
      comandos, portas e caminhos compatíveis com a base.
- [ ] Uma pessoa de fora segue o README e consegue executar o Dashboard.
- [ ] Outra pessoa revisa a documentação.

## 5. Procedimento de validação

1. Comparar scripts, variáveis, workflows e caminhos do README com os arquivos da base e verificar
   os links para documentos locais e repositórios oficiais.
2. Usar uma cópia limpa com Node.js 24, executar `npm ci`, copiar `.env.example` para `.env`
   e iniciar o Vite na porta 5173.
3. Com o Keycloak oficial disponível, conferir login, acesso por papel e logout em mock. Se a
   pilha integrada estiver disponível, alternar para API e conferir a listagem autenticada. Para
   os fluxos assíncronos, usar os serviços correspondentes conforme o README.
4. Executar `npm run build`, `npm run lint`, `npm run format:check`, `npm test` e
   `npm test -- --coverage`. Conferir o comando e os caminhos da mutação pela configuração e
   pelo registro da T41.
5. Revisar o diff dos dois arquivos e rodar `git diff --check`.

## 6. Resultados observados

Validação em 10/12/2026, no Windows x64 com PowerShell, Node.js 24.14.1, npm 11.11.0, Chromium
em perfil descartável, Docker Engine 29.7.2 e Compose 5.4.0. A instalação usou uma cópia limpa
de `22114b1`. Keycloak e PostgreSQL rodaram com o Compose oficial em rede e volumes exclusivos,
com credenciais fictícias. A porta 5432 do host estava indisponível, então o PostgreSQL foi
publicado em 15432 e o backend usou a mesma porta. As portas 5173, 8081 e 8080 foram preservadas.

| Verificação                             | Resultado observado                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roteiro de instalação                   | `npm ci --no-audit --no-fund` instalou 452 pacotes. `Copy-Item .env.example .env` e `npm run dev -- --strictPort` iniciaram o Vite. `/login` respondeu HTTP 200.                                                                                                                                                                                                                                                  |
| Keycloak e mock                         | `docker compose config --quiet` passou. Keycloak 26.8.2 publicou o emissor local esperado. No Chromium, professor criou uma sessão com preset, recebeu o código de ingresso, viu a sessão na lista, abriu as prévias e retornou a uma rota protegida com parâmetros e fragmento. Coordenador abriu Coordenação e participante recebeu acesso negado. Após **Sair**, o Keycloak abriu um novo formulário de login. |
| Modo API                                | O backend `d440750` compilou com `mvnw.cmd -B -DskipTests clean package` e executou no perfil `local` com JDK 21. `/actuator/health` respondeu HTTP 200. Após alternar para `api`, o Chromium confirmou login e logout e a listagem autenticada `GET /api/v1/sessions` respondeu HTTP 200 pelo proxy do Vite.                                                                                                     |
| `npm run build`                         | Passou. Bundle principal de 527,26 kB, com aviso do Vite para chunks acima de 500 kB.                                                                                                                                                                                                                                                                                                                             |
| `npm run lint` e `npm run format:check` | Passaram.                                                                                                                                                                                                                                                                                                                                                                                                         |
| `npm test`                              | 187 testes passaram em 11 arquivos.                                                                                                                                                                                                                                                                                                                                                                               |
| `npm test -- --coverage`                | 187 testes passaram. Cobertura V8 de 79,03% de instruções, 72,02% de branches, 79,43% de funções e 81,70% de linhas. HTML em `coverage/index.html`.                                                                                                                                                                                                                                                               |
| Mutação                                 | `npm run test:mutation` corresponde a `stryker run`. Os caminhos de HTML e JSON batem com a configuração, o workflow e os arquivos locais em `reports/mutation/`. O registro da T41 documenta 47,98% e 60,68% na medição inicial e final daquela tarefa. A campanha ficou sem nova execução nesta revisão documental.                                                                                             |
| Referências e revisão                   | Scripts, seis variáveis de ambiente, portas, rotas e caminhos conferidos. Links locais resolvidos e links HTTPS do GitHub com HTTP 200. As âncoras dos guias foram verificadas nos títulos da revisão consultada. `git diff --check` e a checagem equivalente para a SPEC nova passaram.                                                                                                                          |

O README anterior recomendava Node.js 22.12+, descrevia o logout com botão de entrada e
apontava uma chamada protegida à API como pendência inicial. O lockfile atual requer pelo
menos 22.13 na linha 22, a rota de retorno abre o login do Keycloak automaticamente e
a consulta autenticada foi confirmada nesta validação. Não houve falha funcional nos
cenários exercitados.

## 7. Limitações e pendências

A [T53](https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/17) segue aberta.
A base consultada não tem configuração, suíte, script ou workflow de Playwright. A referência
opcional ao adaptador do Vitest no lockfile não disponibiliza a suíte da T53.

A validação integrada desta tarefa cobriu o acesso autenticado e a listagem. Recepção de eventos
do Cliente ARGOS, SSE real, armazenamento de evidências e geração de PDFs ficam nos roteiros
integrados. A SPEC 014 registra verificações anteriores desses fluxos de consulta e relatórios em
pilha real. A validação institucional do SUAP segue o roteiro próprio.

A reprodução por uma pessoa de fora e a revisão independente exigidas na issue #16 continuam
pendentes.

[projeto]: https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project
[infra-local]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/servicos-locais.md
[tema]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/tema-login-keycloak.md
[suap]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/tests/t33/HOMOLOGACAO.md
[deploy]: https://github.com/Argos-Exam-Monitor-System/argos-infra/blob/develop/docs/infra/deploy.md
[backend]: https://github.com/Argos-Exam-Monitor-System/argos-backend/blob/develop/README.md
[evidencias]: https://github.com/Argos-Exam-Monitor-System/argos-evidence/blob/develop/README.md
[relatorios]: https://github.com/Argos-Exam-Monitor-System/argos-report/blob/develop/README.md
