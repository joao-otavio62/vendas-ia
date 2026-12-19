# Equipe de agentes e contexto do VendasIA

Este arquivo e a referencia duravel para a equipe Copilot deste repositorio. O arquivo
`.github/copilot-instructions.md` manda os agentes le-lo no inicio das tarefas e registrar aqui
resultados relevantes. Atualize os registros no final, sem substituir entradas anteriores.

## Contexto do produto

VendasIA e um SaaS para vendedores e representantes autonomos. O frontend e Angular com Tailwind; a
API e ASP.NET Core com EF Core e PostgreSQL. O cadastro assistido extrai dados de cliente e venda,
resolve produtos contra o catalogo do vendedor, valida os dados e so grava cliente/venda depois de
confirmacao explicita. A IA pode usar o extrator heuristico local ou um provedor configurado.
Consulte `README.md` e `docs/adr/` para a arquitetura e regras detalhadas.

Segredos ficam em `.env` ou em armazenamento local de segredos e nunca entram neste historico.
Dados pessoais usados em exemplos ou testes devem ser ficticios/sinteticos.

## Os seis agentes

| Papel | Arquivo | Responsabilidade |
|---|---|---|
| Especialista SaaS de Vendas | `.github/agents/saas-vendas.agent.md` | Jornada comercial, onboarding, conversao, retencao, requisitos e metricas SaaS. |
| Designer Web UI/UX | `.github/agents/designer-ui-ux.agent.md` | Direcao visual, fluxos, interacoes, acessibilidade e especificacoes para implementacao. |
| Engenheiro Frontend Angular | `.github/agents/frontend-angular.agent.md` | Implementar especificacoes em Angular/TypeScript e validar o frontend. |
| Especialista em Automacao com IA | `.github/agents/automacao-ia.agent.md` | Extracao, automacoes e integracoes de IA com validacao, privacidade e recuperacao. |
| Especialista Backend .NET | `.github/agents/backend-dotnet.agent.md` | API ASP.NET Core, regras de negocio, persistencia e testes. |
| Tech Lead VendasIA | `.github/agents/tech-lead.agent.md` | Coordenar, delegar, validar e integrar o trabalho; manter este historico. |

O Designer e o Engenheiro Frontend carregam, respectivamente, as skills `ui-ux-design` e
`angular-frontend`. O Tech Lead carrega `tech-lead-governance`. As skills estao em
`.github/skills/` e definem rotinas reutilizaveis. Verifique a disponibilidade delas no harness
ativo; se nao forem carregadas, siga suas instrucoes a partir dos arquivos.

## Protocolo de colaboracao

1. Use o Tech Lead como coordenador da tarefa. Ele identifica o escopo, consulta este contexto e
   escolhe apenas os especialistas necessarios.
2. O Tech Lead entrega a cada especialista um objetivo limitado, contexto e resultado esperado.
   Frentes independentes podem ocorrer em paralelo; dependencias devem ser tratadas em sequencia.
3. O especialista devolve ao agente que o invocou um relatorio com objetivo, arquivos lidos/alterados,
   decisoes, validacoes e resultados, riscos e pendencias. O relatorio do subagente e a comunicacao
   entre agentes; nao se deve presumir que um agente enviou mensagens diretamente a outro.
4. O Tech Lead valida as recomendacoes, integra as mudancas e executa verificacoes relevantes. Se um
   especialista for selecionado diretamente, ele prepara o mesmo relatorio para encaminhamento ao
   Tech Lead/usuario.
5. Ao final de alteracoes ou investigacoes significativas, o Tech Lead acrescenta uma entrada no
   historico abaixo. Registre acoes e resultados verificaveis, nao raciocinio privado, cada chamada
   de ferramenta, segredos ou dados pessoais.

Para coordenacao automatica, selecione **Tech Lead VendasIA** no seletor de agentes do Copilot. As
definicoes orientam o comportamento, mas nao iniciam agentes por conta propria; o Tech Lead precisa
invoca-los como subagentes quando o trabalho justificar.

## Historico de trabalho

### 2026-12-19 — Contexto local e cadastro assistido

- Contexto importado da sessao: o ambiente de desenvolvimento usa Docker Compose; API em
  `localhost:5080`, frontend em `localhost:4200` e PostgreSQL publicado em `localhost:5434` para
  evitar conflitos de portas locais. Os valores do `.env` nao sao registrados aqui.
- Foi corrigido um comentario XML invalido em `backend/Directory.Build.props` que impedia a
  compilacao. Foi adicionado o script `npm run dev` ao frontend; o proxy Angular encaminha `/api`
  para a API na porta 5080.
- O extrator heuristico foi ampliado para frases de venda em linguagem natural, nome apos
  “para/pra/pro”, quantidades por extenso e descricao de produto. A regex de telefone deixou de
  aceitar fragmentos de documento e rascunhos podem limpar telefone antigo derivado de CPF/CNPJ.
- Restricoes confirmadas: CPF/CNPJ continua sujeito aos digitos verificadores; produto e tipo
  precisam resolver para o catalogo do vendedor; “valor total” nao e automaticamente tratado como
  valor unitario, que pode continuar vindo do preco-base do catalogo.
- Validacao registrada: 37 testes unitarios passaram; a API reconstruida respondeu HTTP 200 em
  `/health/ready`. Avisos de analisadores preexistentes nao foram tratados como parte dessa tarefa.

### 2026-12-19 — Criacao da equipe de agentes

- Criados seis agentes de workspace, tres skills e instrucoes automaticas do Copilot para leitura
  deste contexto, relatorios ao Tech Lead e atualizacao do historico.
- Fontes de formato consultadas: documentacao oficial atual do VS Code para
  [custom agents](https://code.visualstudio.com/docs/agent-customization/custom-agents),
  [agent skills](https://code.visualstudio.com/docs/agent-customization/agent-skills) e seus
  arquivos de referencia.
- Validacao pendente no editor: confirmar que os seis agentes e tres skills aparecem no seletor
  depois de recarregar as customizacoes do workspace.

### 2026-12-19 — Interpretacao de venda em linguagem natural

- Agentes consultados: Especialista SaaS de Vendas (regras e ambiguidades de produto), Especialista
  em Automacao com IA (auditoria somente leitura do fluxo), Especialista Backend .NET (extracao
  heuristica e testes), e Engenheiro Frontend Angular (continuidade da sessao no chat).
- O extrator passou a reconhecer frases como “fiz uma venda de uma carta ...”, quantidade singular,
  nome apos “para”, valores abreviados como “300 mil” para uma unidade e produtos presentes no
  catalogo. Valor total de multiplas unidades nao e convertido automaticamente em valor unitario.
  Produto fora do catalogo continua sem resolucao e precisa ser escolhido/cadastrado.
- Mantida a regra de seguranca: dados parciais sao mesclados no rascunho, CPF/CNPJ e demais campos
  continuam sujeitos a validacao e cliente/venda so sao gravados apos confirmacao explicita.
- O Frontend continua enviando `sessaoId`; foi corrigida uma condicao de corrida em que a resposta
  atrasada de retomada da sessao podia sobrescrever uma interacao recente.
- Evidencia do relato do usuario: a API ativa respondia sem os campos interpretados pela versao nova.
  O container tinha sido iniciado antes das alteracoes locais; foi reconstruido sem cache e recriado
  com o codigo atual.
- Arquivos do fluxo: `backend/src/VendasIA.Api/Infrastructure/Llm/ExtratorLlm.cs`,
  `backend/src/VendasIA.Api/Features/Ia/Rascunho.cs`,
  `backend/tests/VendasIA.Tests/Unit/RegrasPurasTests.cs`,
  `frontend/src/app/pages/ia/ia-chat.component.ts` e seu teste de componente.
- Validacoes: `dotnet test --no-restore --filter 'Category!=Integracao'` — 41 aprovados, 0 falhas;
  teste focado do chat Angular — 1 aprovado; build Docker da API sem cache concluido;
  `/health/ready` — HTTP 200. Permanecem avisos preexistentes de analisadores .NET.
- Protecao para repeticao do problema: apos alteracoes no backend, reconstruir e recriar a API em
  execucao; testes locais do codigo-fonte nao atualizam automaticamente o container ja iniciado.

### 2026-12-19 — Correcao de valores e nome na extracao

- Agentes consultados: nenhum nesta correcao pontual; investigacao e integracao conduzidas pelo Tech
  Lead usando o historico e os testes do parser.
- Evidencia verificada na resposta reproduzida: numero sem separador era truncado pelo primeiro ramo
  da regex (`300000` lido como `300`), e a captura do nome podia incluir o artigo antes de “CPF”.
- Ajustada a captura de milhares agrupados e nao agrupados, incluindo `300000`, `300.000,00`,
  `300 mil` e `por R$ 300000`; a captura do cliente agora para antes de “o CPF dele”.
- A imagem do catalogo mostra uma categoria de consorcio de imovel com zero produtos. Categoria nao
  e produto vendavel; a venda continua exigindo um produto real e ativo no catalogo. Nenhum produto
  foi criado automaticamente.
- Arquivos alterados: `backend/src/VendasIA.Api/Infrastructure/Llm/ExtratorLlm.cs` e
  `backend/tests/VendasIA.Tests/Unit/RegrasPurasTests.cs`.
- Validacao: 45 testes unitarios aprovados, zero falhas; build sem cache da API concluido;
  `/health/ready` respondeu HTTP 200; `git diff --check` sem erros.
- Prevencao: manter casos de regressao para numeros monetarios sem pontuacao, formatos brasileiros
  e marcadores de CPF apos o nome.

### 2026-12-19 — Parcelas obrigatorias no catalogo

- Agentes consultados: Especialista Backend .NET (contrato, validacao e compatibilidade de banco) e
  Engenheiro Frontend Angular (formulario, exibicao, fluxo de edicao e testes).
- Produtos novos e atualizados exigem quantidade de parcelas inteira e positiva na API e no
  formulario. Produtos legados sem esse dado permanecem sem valor presumido, sao identificados na
  interface e precisam ser completados antes de salvar ou alternar seu estado.
- No fluxo Development sem migrations, a inicializacao adiciona a coluna nullable de forma
  idempotente; nenhuma alteracao de dados de produtos existentes e feita. O seletor de venda tambem
  mostra a quantidade de parcelas informada no catalogo.
- Arquivos do requisito: `backend/src/VendasIA.Api/Domain/Entidades.cs`,
  `backend/src/VendasIA.Api/Features/Catalogo/Catalogo.cs`,
  `backend/src/VendasIA.Api/Infrastructure/Persistence/AppDbContext.cs`,
  `backend/src/VendasIA.Api/Infrastructure/Persistence/Inicializacao.cs`,
  `backend/tests/VendasIA.Tests/Unit/RegrasPurasTests.cs`,
  `frontend/src/app/core/modelos.ts`, `frontend/src/app/core/api.service.ts`,
  `frontend/src/app/pages/catalogo/catalogo.component.ts`,
  `frontend/src/app/pages/catalogo/catalogo.component.spec.ts` e
  `frontend/src/app/pages/vendas/venda-manual.component.ts`; `README.md` documenta o novo campo.
- Validacoes: `dotnet test backend/tests/VendasIA.Tests/VendasIA.Tests.csproj --no-restore
  --filter "Category!=Integracao"` — 49 aprovados, 0 falhas; `npm run build` — concluido;
  `npm run test:ci` — 10 aprovados; `git diff --check` — sem erros.
- Pendencia operacional: reiniciar/reconstruir a API em execucao para aplicar o codigo e a
  atualizacao do schema local; testes de integracao e migrations de producao nao foram executados.
