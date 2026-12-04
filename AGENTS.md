# ARGOS Dashboard

Este repositório contém o dashboard web de professores e coordenadores para acompanhamento de sessões de avaliação do ARGOS.

## Trabalhe a partir da issue

- A fonte de verdade do projeto (escopo, requisitos, registro de decisões, contratos comuns, arquitetura, modelo de dados e testes) está em [argos-infra/docs/project](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project) e vale sobre qualquer documento deste repositório, issue ou cópia no Drive (`0312-Q15`). Leia de lá o [registro de decisões](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project/decisoes.md), os [contratos comuns](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project/contratos/README.md) e o [glossário](https://github.com/Argos-Exam-Monitor-System/argos-infra/tree/develop/docs/project/glossario.md) antes de implementar.
- Leia a issue, a spec correspondente em `docs/specs/` e o código que será alterado. A issue delimita a entrega. A spec registra o comportamento e os critérios de aceite. Use o protótipo como referência visual.
- Para mudanças de fluxo, interface ou integração, mantenha uma spec curta quando a issue precisar de detalhamento. Uma issue pequena com comportamento e verificação claros já serve como spec.
- Se as fontes divergirem em um ponto que muda escopo, comportamento ou contrato de integração, vale o `docs/project`; registre a divergência e confirme a decisão antes de implementar esse ponto. Resolva detalhes locais seguindo o código existente.

## Código e interface

- Preserve a stack e as convenções do repositório. Use React, TypeScript e o React Router existente. Use `@/` para imports a partir de `src/`.
- Organize a UI com Atomic Design. Componha átomos (elementos básicos), moléculas (grupos com uma função), organismos (seções completas), templates (estrutura da tela) e páginas (instâncias ligadas às rotas). Crie arquivos e pastas apenas para os níveis que a interface já usa.
- Procure componentes e estilos existentes antes de criar outros. Reaproveite ou adapte a implementação compartilhada quando ela puder atender ao protótipo e preservar os usos atuais. Centralize os tokens visuais comuns. Mantenha o estado perto de quem o usa e evite camadas sem uso concreto.
- Quando houver protótipo, derive dele a marca, a tipografia, as cores, as dimensões, os espaçamentos, a composição e os estados visuais. Abra a referência e compare o resultado no navegador antes de declarar que corresponde ao design.
- Em telas, priorize HTML semântico, foco visível, navegação por teclado e texto em português do Brasil. Use rótulos claros para carregamento, erro, vazio e funcionalidades ainda indisponíveis.
- Use dados reais somente com contratos confirmados. Identifique qualquer prévia como demonstração. Mantenha credenciais e dados de participantes fora do código, das referências públicas e das variáveis `VITE_*`, que são públicas.

## Verificação

- Use os testes existentes e cubra cenários novos quando houver comportamento relevante para proteger. Para mudanças de interface, confira os fluxos afetados no navegador em desktop e no tamanho menor previsto na spec.
- Antes de concluir mudanças na aplicação, rode `npm run build`, `npm run lint`, `npm run format:check` e `npm test`. Informe o resultado observado e o que ficou pendente.
