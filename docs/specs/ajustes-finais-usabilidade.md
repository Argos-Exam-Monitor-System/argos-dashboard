# ARGOS Dashboard · Ajustes finais de usabilidade

**Branch** `fix/dashboard-usability`

## Escopo e referências

O pedido de ajustes finais define o escopo. Foram consultadas as SPECs 010, 011, 012 e 014
e as issues [#10][issue-10], [#11][issue-11], [#12][issue-12] e [#14][issue-14].
A referência visual é o protótipo local
`docs/ARGOS · Dashboard v2.html`. A fonte central é `argos-infra/docs/project` na revisão
`d843036`. Aplicam-se RF-10 a RF-12, RF-49, RN-11, RN-12, RN-20 e a decisão
`API-Q-12`. O OpenAPI do backend confirma o dono como responsável pela troca, o retorno
`AccessCode`, a autoria da sessão e o `PUT` que cria cópia de preset de outro autor.

## Plano e comportamento

1. Sala de espera. Mostrar **Trocar código** quando o código vigente estiver visível ao dono
   da sessão não finalizada e **Gerar novo código** quando o texto estiver indisponível.
   Compartilhar a confirmação do Ao vivo e manter uma confirmação da Sala de espera aberta
   por vez. Explicar a invalidação, cancelar sem POST e bloquear submissões repetidas.
   Aplicar o código e `generated_at` retornados pelo POST ao estado da tela e ao
   `EntryCodeStore`. Manter o código anterior na interface quando a solicitação falhar.
2. Presets. Usar `owned` nas ações da lista e de Nova sessão. O dono edita e pode excluir
   conforme as regras atuais. Presets do sistema e de outros professores mostram o ícone
   e o rótulo de cópia e abrem um formulário preenchido, com nome sugerido e aviso de
   preservação do original. O envio continua no `PUT` existente. Nova sessão seleciona
   o preset devolvido após salvar.
3. Professor responsável. Usar `AssessmentSession.teacher.name` como metadado da Sala de
   espera, do Ao vivo e de cada sessão da lista institucional de Relatórios. Conferir
   Histórico, detalhe de Relatórios, Coordenação e as listas exclusivamente próprias.

## Verificação em 10/12/2026

- O formulário mantém a seleção confirmada pela API se o preset recém-salvo estiver fora
  da página retornada pela recarga. Os testes usam dados fictícios e exercitam essa condição.
- Histórico e o detalhe de Relatórios já identificam o professor em `SessionHeading`.
  Coordenação já mostra o nome por sessão. A lista e o cartão ativo de Minhas sessões
  exibem somente sessões próprias.
- Build, lint, formatação e `git diff --check` passaram. O build registrou o aviso de
  bundle JavaScript acima de 500 kB. O Vitest passou em 192 testes de 11 arquivos, com e
  sem V8. Cobertura global de 79,75% de instruções, 72,89% de branches, 80,56% de funções
  e 82,44% de linhas.
- Os intervalos da Sala de espera, Ao vivo e Relatórios foram conferidos contra
  `b17969b`, revisão da configuração original da T41, e relocalizados no código atual.
  Em Relatórios, a decisão de liberar os pedidos após carregar o detalhe agora fica
  entre a resolução de `context` e a renderização de `SessionReports`. A seleção de arquivos
  e a lógica de autorização permanecem as mesmas. As mudanças nos intervalos exigem uma
  nova linha de base oficial antes de comparar escores. A campanha ficou pendente. Os
  desvios anteriores em arquivos fora das três telas ficaram fora deste ajuste.
- O Chromium abriu as pranchas de Sala de espera, Ao vivo e Relatórios e permitiu comparar
  os cabeçalhos, as ações e a lista institucional. As telas alteradas foram conferidas em
  1440 e 390 px, sem rolagem horizontal. A Sala de espera foi exercitada com Tab e Enter,
  incluindo foco visível e retorno do foco ao cancelar. Nomes longos foram simulados no
  navegador para conferir a quebra de linha. A prancha específica de Presets ficou
  indisponível, e a comparação usou o padrão visual existente do Dashboard.
- A validação usou Keycloak, PostgreSQL, RabbitMQ e MinIO em um Compose isolado, a API
  já compilada da revisão `9286fe3` (T30) e contas fictícias. Professor e coordenador
  trocaram o código em sessão própria. O professor cancelou pelo teclado sem POST,
  confirmou uma troca com um POST e viu o novo código ao abrir o Ao vivo. Em sessão
  alheia o coordenador viu o professor responsável e ficou sem acesso ao código ou
  às ações de condução. A lista institucional exibiu dois responsáveis distintos.
  Após a troca, o `POST /api/v1/enrollments` real respondeu `422` para o código anterior e
  `201` para o novo.
- A API local consultada usa o contrato anterior de `GET /api/v1/presets`, uma lista sem
  `owned`. O Dashboard já consome uma página de presets com `owned`. A diferença bloqueia
  a validação integrada dos formulários de presets com essa revisão. No navegador e
  nos testes do Dashboard, esse recurso usou respostas de teste no formato paginado
  esperado. O teste de ingresso e as operações de sessão usaram a API real.

## Aceite

- [x] Troca e recuperação de código, cancelamento, falha, submissão única, propriedade,
      sessão finalizada e continuidade da Sala de espera para Ao vivo.
- [x] Edição própria e cópia de ambos os tipos de preset compartilhado, com ícones, rótulos,
      envio sob confirmação e seleção do resultado em Nova sessão.
- [x] Professor correto nas sessões próprias e alheias, identificação na lista institucional
      de Relatórios e permissões preservadas.
- [x] Verificações automatizadas, comparação no navegador em 1440 e 390 px com teclado e
      nomes longos, e revisão dos intervalos de mutação da T41.
- [x] Na pilha real, verificar os dois papéis e obter rejeição do código antigo e aceite do novo.
- [ ] Validar os presets com uma revisão da API que entregue paginação e `owned`.

## Complemento · Linha do tempo e títulos das guias

- No Ao vivo e no Histórico, limitar a lista de eventos a 46 rem ou 82% da altura
  visível, o que for menor. A lista rola quando ultrapassa o limite. Cabeçalho,
  filtros e detalhes ficam fora da área de rolagem. Todos os eventos continuam
  acessíveis, inclusive por teclado com foco visível.
- A navegação do Dashboard atualiza o único título do documento com o nome da
  rota e a marca ARGOS Dashboard. Conferir a troca entre páginas e o acesso
  direto, incluindo estados de autenticação e acesso negado.

O teste no Chromium usou 52 eventos sintéticos. A lista rolou com a roda do mouse
e pelo teclado em 1440 × 900 e 390 × 844 px, com foco visível e seleção do evento
mais antigo. Os títulos foram conferidos em acesso direto e navegação entre telas.
Os três intervalos da T41 abaixo do título removido no Ao vivo foram deslocados
uma linha para manter a seleção anterior.

## Complemento · Ampliação do print

- A miniatura de uma evidência recebida abre um modal no Ao vivo e no Histórico.
  A imagem é exibida até 25% maior que o tamanho original quando há espaço no modal.
  A captura inteira se ajusta à área disponível.
- Fechar pelo X, com rótulo acessível **Fechar print**, ou pela tecla Escape devolve
  o foco à miniatura. A abertura seleciona o evento para manter o print em análise
  quando chegam novos alertas no Ao vivo.
- O modal reutiliza o JPEG já carregado para a miniatura conforme `API-R-01`.
  As permissões e os estados de evidência seguem o fluxo existente.

O teste no Chromium com dados de demonstração conferiu a ampliação no Ao vivo
em 1440 × 900 px e no Histórico em 390 × 844 px. O print continuou aberto com a
chegada de outro alerta. Escape e o botão de fechar devolveram o foco à miniatura. Os
intervalos selecionados da T41 em `LiveActivity.tsx` foram realinhados.

[issue-10]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/10
[issue-11]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/11
[issue-12]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/12
[issue-14]: https://github.com/Argos-Exam-Monitor-System/argos-dashboard/issues/14
