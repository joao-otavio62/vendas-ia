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

## Os sete agentes

| Papel | Arquivo | Responsabilidade |
|---|---|---|
| Especialista SaaS de Vendas | `.github/agents/saas-vendas.agent.md` | Jornada comercial, onboarding, conversao, retencao, requisitos e metricas SaaS. |
| Designer Web UI/UX | `.github/agents/designer-ui-ux.agent.md` | Direcao visual, fluxos, interacoes, acessibilidade e especificacoes para implementacao. |
| Engenheiro Frontend Angular | `.github/agents/frontend-angular.agent.md` | Implementar especificacoes em Angular/TypeScript e validar o frontend. |
| Especialista em Automacao com IA | `.github/agents/automacao-ia.agent.md` | Extracao, automacoes e integracoes de IA com validacao, privacidade e recuperacao. |
| Especialista Backend .NET | `.github/agents/backend-dotnet.agent.md` | API ASP.NET Core, regras de negocio, persistencia e testes. |
| Tech Lead VendasIA | `.github/agents/tech-lead.agent.md` | Coordenar, delegar, validar e integrar o trabalho; manter este historico. |
| Agente de Testes e Qualidade | `.github/agents/testes-qualidade.agent.md` | Validar diffs integrados, executar testes pertinentes e reportar status funcional com evidencias. |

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
4. Depois de integrar alteracoes, o Tech Lead aciona o Agente de Testes e Qualidade com o diff e os
   criterios de aceite. O agente executa a menor validacao relevante e informa o que foi ou nao
   verificado; o Tech Lead integra o relatorio antes de concluir.
5. O Tech Lead valida as recomendacoes e integra as mudancas. Se um especialista for selecionado
   diretamente, ele prepara o mesmo relatorio para encaminhamento ao Tech Lead/usuario; a validacao
   final continua sendo exigida apos a integracao.
6. Ao final de alteracoes ou investigacoes significativas, o Tech Lead acrescenta uma entrada no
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

### 2026-12-19 — Leitura de nome em mensagem complementar

- Agentes consultados: nenhum; correcao pontual conduzida diretamente pelo Tech Lead.
- Reproduzida a falha em frases complementares como “o nome dele e ...”: o extrator heuristico
  reconhecia nomes por marcador de venda ou formato `nome: valor`, mas nao esse formato conversacional.
- O extrator agora captura nomes e razoes sociais explicitamente informados em frases de complemento.
  Quando o provedor OpenAI omite esse campo, o mesmo reconhecimento deterministico preenche o nome
  apenas se houver um marcador explicito; valores retornados pelo modelo nao sao sobrescritos.
- Arquivos alterados: `backend/src/VendasIA.Api/Infrastructure/Llm/ExtratorLlm.cs`,
  `backend/tests/VendasIA.Tests/Unit/RegrasPurasTests.cs` e este historico.
- Validacoes: 3 testes direcionados aprovados; `dotnet test
  backend/tests/VendasIA.Tests/VendasIA.Tests.csproj --no-restore --filter "Category!=Integracao"`
  — 52 aprovados, 0 falhas; a imagem `api` local foi reconstruida e `/health/ready` respondeu
  `Healthy`.
- Prevencao: manter regressao para frases naturais sem acentos e para respostas de LLM que omitam
  um nome explicitamente informado; os testes usam nomes sinteticos e nao registram dados de clientes.

### 2026-12-19 — Reconhecimento de nome no inicio e quantidade singular

- Agentes consultados: nenhum; continuidade da mesma correcao conduzida diretamente pelo Tech Lead.
- Reproduzidos formatos em que o nome vem no inicio da mensagem, antes do documento, ou em resposta
  curta seguida de artigo e categoria/produto do catalogo. O parser agora reconhece esses nomes e
  quantidade singular somente quando o artigo precede um termo do catalogo; referencias como CPF
  nao sao tratadas como nome nem substituem dados anteriores da sessao.
- Quando o provedor OpenAI omite nome, quantidade ou valor, os campos ausentes podem ser completados
  pela extracao heuristica; valores ja retornados pelo modelo sao preservados.
- Arquivos alterados: `backend/src/VendasIA.Api/Infrastructure/Llm/ExtratorLlm.cs`,
  `backend/tests/VendasIA.Tests/Unit/RegrasPurasTests.cs` e este historico.
- Validacoes: 5 testes direcionados aprovados; `dotnet test
  backend/tests/VendasIA.Tests/VendasIA.Tests.csproj --no-restore --filter "Category!=Integracao"`
  — 54 aprovados, 0 falhas; a imagem `api` local foi reconstruida e `/health/ready` respondeu
  `Healthy`.
- Prevencao: manter regressao para nome antes de documento, resposta curta com quantidade singular e
  mensagens de CPF subsequentes; os exemplos de teste usam somente dados sinteticos.

### 2026-12-19 — Criacao do Agente de Testes e Qualidade

- Agentes consultados: nenhum; definicao conduzida diretamente pelo Tech Lead.
- Criado o agente de validacao para revisar diffs integrados, escolher e executar os testes
  pertinentes e reportar status funcional com comandos, evidencias, cobertura, riscos e pendencias.
  O agente e somente leitura/execucao: falhas voltam ao Tech Lead para correcao pelo responsavel.
- Atualizadas as instrucoes do workspace e do Tech Lead para exigir a validacao apos toda alteracao
  em arquivos do projeto, inclusive declaracao explicita quando nao houver teste aplicavel.
- Arquivos alterados: `.github/agents/testes-qualidade.agent.md`,
  `.github/agents/tech-lead.agent.md`, `.github/copilot-instructions.md` e este historico.
- Validacao: revisao dos comandos de teste documentados no README e scripts do frontend;
  `git diff --check` executado sem erros. A verificacao visual de disponibilidade no seletor do
  VS Code depende de recarregar as customizacoes do workspace.

### 2026-12-19 — Investigacao de nome e quantidade nulos

- Agentes consultados: Especialista em Automacao com IA e Especialista Backend .NET foram invocados
  para diagnosticos independentes, mas ambos foram cancelados antes de retornar relatorio; a analise
  final foi feita diretamente pelo Tech Lead.
- Verificado o fluxo: `ServicoConversa` passa cada mensagem ao `IExtratorLlm`, mescla a extracao em
  `RascunhoCadastro` e serializa o estado; no container local, o provedor ativo e `Heuristico`.
- Um teste de regressao com dados sinteticos e formato equivalente (nome no inicio, documento
  formatado sem rotulo, PF, quantidade singular antes do tipo/produto e valor) passou no extrator
  heuristico. Os testes existentes tambem cobrem resposta curta de nome + quantidade e fallback do
  provedor OpenAI quando faltam esses campos.
- A verificacao de codigo-fonte nao reproduziu os valores nulos relatados. Nao foi executada chamada
  autenticada ao endpoint com a sessao do usuario; portanto, ainda nao se pode afirmar se a resposta
  veio da mesma instancia/rota local nem validar o estado daquela sessao. Nenhum dado pessoal do
  exemplo foi registrado.
- Arquivos alterados nesta investigacao: `backend/tests/VendasIA.Tests/Unit/RegrasPurasTests.cs` e
  este historico. A implementacao heuristica ja existente foi analisada, sem nova mudanca de produto
  neste diagnostico.
- Validacoes: teste direcionado do formato de mensagem — 1 aprovado; `git diff --check` sem erros.
- Proximo passo diagnostico: confirmar que o frontend usa o proxy configurado para a API na porta
  5080 e testar uma nova sessao apos garantir que o container esta na imagem reconstruida; se ainda
  falhar, capturar somente o texto enviado e a resposta da mesma requisicao, omitindo documento e
  outros dados pessoais.
- Atualizacao apos novo relato do usuario: o nome passou a ser extraido, mas a quantidade continua
  nula na resposta real. O caso equivalente com dados sinteticos foi reexecutado no extrator e passou;
  o container local foi verificado com provedor `Heuristico` e estado `Healthy`. Nao foi aplicado
  default silencioso de quantidade, pois isso poderia gravar vendas com unidades presumidas.
- A divergencia entre o teste do parser e a resposta real permanece inconclusiva sem confirmar a URL
  da requisicao e o texto exato enviado (anonimizado, preservando ordem e palavras); o teste unitario
  nao observa o payload efetivamente recebido pelo endpoint.

### 2026-12-19 — Distincao entre unidades vendidas e parcelas

- Agentes consultados: nenhum; ajuste pontual conduzido pelo Tech Lead com validacao obrigatoria do
  Agente de Testes e Qualidade.
- O parser de quantidade agora aceita contagens rotuladas sem pontuacao, numeros seguidos de
  `cartas`/`cotas` e formas como `1 carta em 64 parcelas`. A instrucao do extrator OpenAI diferencia
  quantidade de unidades vendidas de prazo em parcelas.
- A mensagem de campo faltante foi esclarecida para solicitar a quantidade de unidades vendidas,
  com exemplo de uma carta/cota. `64 parcelas 64` continua sem quantidade de unidades, pois nao
  informa quantas cartas/cotas foram vendidas; nao se infere 64 para evitar gravacao incorreta.
- Arquivos alterados: `backend/src/VendasIA.Api/Infrastructure/Llm/ExtratorLlm.cs`,
  `backend/src/VendasIA.Api/Features/Ia/Rascunho.cs`,
  `backend/tests/VendasIA.Tests/Unit/RegrasPurasTests.cs` e este historico.
- Validacoes: 7 testes direcionados aprovados; `dotnet test
  backend/tests/VendasIA.Tests/VendasIA.Tests.csproj --no-restore --filter "Category!=Integracao"`
  — 61 aprovados, 0 falhas. `git diff --check` sem erros.
