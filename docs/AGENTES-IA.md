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

### 2026-12-21 — Assistente com IA e agendamentos locais

- Objetivo: ampliar a area de cadastro de IA para um Assistente com IA no painel, consultas
  resumidas de clientes/vendas, sugestoes operacionais e agendamentos persistidos para lembrete no
  WhatsApp do vendedor.
- WhatsApp no assistente foi limitado ao plano `profissional`; a interface principal foi mantida no
  painel web. As credenciais da WhatsApp Cloud API ainda nao foram configuradas, entao o lembrete
  fica preparado mas nao sera enviado enquanto a integracao estiver desabilitada.
- Arquivos principais: `backend/src/VendasIA.Api/Domain/Entidades.cs`,
  `backend/src/VendasIA.Api/Domain/Enums.cs`,
  `backend/src/VendasIA.Api/Infrastructure/Persistence/AppDbContext.cs`,
  `backend/src/VendasIA.Api/Features/Agendamentos/AgendamentosController.cs`,
  `backend/src/VendasIA.Api/Features/Agendamentos/NotificadorAgendamentos.cs`,
  `backend/src/VendasIA.Api/Features/Ia/AssistenteController.cs`,
  `backend/src/VendasIA.Api/Features/Ia/ProcessadorWhatsApp.cs`,
  `frontend/src/app/pages/ia/ia-chat.component.ts`,
  `frontend/src/app/core/api.service.ts` e `frontend/src/app/core/modelos.ts`.
- Validacao: build Docker da API concluido e containers reiniciados; API `/health/ready` e frontend
  em `localhost:4200` responderam HTTP 200. O frontend foi compilado pelo servidor Angular no
  contêiner. A compilacao local fora do Docker nao foi conclusiva porque os targeting packs do
  .NET 8 nao estavam instalados no SDK local do ambiente.
- Pendencias: configurar WhatsApp Cloud API, templates e verificacao da Meta quando aplicavel;
  adicionar interface de lista/conclusao/cancelamento dos agendamentos e ampliar alteracoes
  solicitadas pelo usuario sobre clientes com confirmacoes e comandos estruturados.

### 2026-12-21 — Correcao de horarios do assistente

- Corrigido o agendamento conversacional para interpretar a hora no fuso configurado
  `America/Sao_Paulo`, em vez de comparar um horario local construído com offset UTC.
- Horarios persistidos sao convertidos para UTC, exigencia do PostgreSQL `timestamptz`, e a
  resposta volta ao fuso local. O titulo remove marcadores naturais como “as 9:45” e “de hoje”.
- Validacao com payload sintetico `agende ligar para joao as 9:45 de hoje`: API respondeu
  `Agendamento criado para 21/12/2026 às 09:45: ligar para joao.` com ID persistido.
- Arquivos: `backend/src/VendasIA.Api/Features/Ia/AssistenteController.cs` e este historico.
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

### 2026-12-19 — Repaginacao responsiva do frontend

- Agentes consultados: Designer Web UI/UX especificou a direcao visual e os criterios de
  acessibilidade; Engenheiro Frontend Angular implementou o redesign; Agente de Testes e Qualidade
  validou independentemente o diff final. O Tech Lead revisou a integracao e encaminhou correcoes
  para o drawer mobile, a demonstracao e as telas Conta/Admin.
- A skill Taste anexada foi lida seletivamente, sem extrair o arquivo inteiro, executar scripts ou
  copiar imagens. O frontend usa estilos e ilustracao originais; nenhuma dependencia foi adicionada.
- O redesign introduziu tokens claros/escuros, shell responsivo com drawer e foco de teclado, landing
  com simulador local e estados reais de planos, feedback nos formularios, tabelas responsivas,
  resumo textual de grafico, autocomplete acessivel, transicao reduzida de movimento na demonstracao
  e estados de carregamento/erro/vazio/sucesso em Conta/Admin. As regras e contratos da API foram
  preservados.
- Arquivos alterados: `frontend/src/app/pages/app-shell/app-shell.component.ts`,
  `frontend/src/app/pages/app-shell/app-shell.component.spec.ts`,
  `frontend/src/app/pages/auth/auth.components.ts`,
  `frontend/src/app/pages/catalogo/catalogo.component.ts`,
  `frontend/src/app/pages/clientes/clientes.component.ts`,
  `frontend/src/app/pages/clientes/perfil-cliente.component.ts`,
  `frontend/src/app/pages/conta/conta-admin.components.ts`,
  `frontend/src/app/pages/conta/conta-admin.components.spec.ts`,
  `frontend/src/app/pages/ia/ia-chat.component.ts`,
  `frontend/src/app/pages/landing/landing.component.html`,
  `frontend/src/app/pages/landing/landing.component.ts`,
  `frontend/src/app/pages/landing/landing.component.spec.ts`,
  `frontend/src/app/pages/vendas/venda-manual.component.ts`, `frontend/src/index.html`,
  `frontend/src/styles.css` e `frontend/tailwind.config.js`.
- Validacoes finais independentes: `npm run build` passou; `npm run test:ci` resultou em 18 testes
  aprovados e 0 falhas com Chrome Headless 159; `git diff --check` sem erros de whitespace. A
  verificacao visual reportada pelo agente cobriu a landing em 320, 768 e 1280 px; Conta/Admin nao
  foram visualmente inspecionadas porque exigem autenticacao. O servidor de teste na porta 4201 foi
  confirmado encerrado.
- Limitacoes registradas: ainda faltam assertions especificas para preservacao de itens durante
  falha de refresh da lista Admin e para a regra de movimento reduzido em runtime. Cadastro real,
  persistencia contra API e telas autenticadas nao foram exercitados; nenhum segredo ou dado pessoal
  foi acessado.

### 2026-12-19 — Integracao dos arquivos fornecidos para a landing

- O HTML e CSS anexados foram aplicados ao `LandingComponent`; as adicoes TypeScript foram mescladas
  ao componente existente, preservando a chamada real de planos e mantendo a simulacao local sem
  envio ou persistencia de mensagens.
- Regras de estilo da landing foram escopadas em `app-landing` no CSS global para cumprir o
  orcamento de estilos do Angular; fontes requeridas foram adicionadas ao `index.html`. O teste do
  simulador valida entrada de texto e interpretacao local.
- Arquivos do escopo: `frontend/src/app/pages/landing/landing.component.html`,
  `frontend/src/app/pages/landing/landing.component.css`,
  `frontend/src/app/pages/landing/landing.component.ts`,
  `frontend/src/app/pages/landing/landing.component.spec.ts`, `frontend/src/styles.css` e
  `frontend/src/index.html`.
- Validacoes conduzidas pelo Tech Lead: `npm run build` concluido sem avisos de orcamento;
  `npm run test:ci` — 18 aprovados, 0 falhas; `git diff --check` sem erros de whitespace.
- Limitacao: nao houve validacao visual em navegador; efeitos de fontes externas dependem de
  conectividade. A validacao independente do Agente de Testes e Qualidade foi solicitada antes da
  conclusao.

### 2026-12-19 — Validacao independente da landing fornecida

- Agente de Testes e Qualidade revisou os arquivos da landing e executou o teste focado no diretório
  `frontend`: 1 aprovado, 0 falhas. A primeira tentativa na raiz falhou por ausência de
  `package.json` nesse diretório; a execução no diretório correto passou.
- O agente verificou que o texto da demonstração segue para `simularExtracao` local e que a chamada
  de rede identificada carrega planos, sem enviar o texto digitado. `git diff --check` passou; foram
  observados apenas avisos de conversão LF/CRLF do Git.
- A validação visual em navegador, a renderização com resposta real de planos e os estados de erro/
  retentativa da API não foram executados. O build e os 18 testes completos haviam passado na
  validação do Tech Lead.

### 2026-12-19 — Tema de papel e tinta em todo o frontend

- Agentes consultados: Designer Web UI/UX especificou como estender papel, tinta azul e régua sem
  transformar as telas internas em réplicas da landing; Engenheiro Frontend Angular integrou o
  tema nos tokens e componentes compartilhados; Agente de Testes e Qualidade revisou o diff e
  executou validação independente.
- Os tokens semânticos claro/escuro agora usam fundo de mesa azul-claro, superfícies de papel,
  texto azul-marinho, bordas de régua e azul de caneta como ação principal. Cards recebem borda
  superior discreta; controles, tabelas, navegação e abas usam os mesmos tokens. Preferência de
  tema, fluxos, contratos e dependências foram preservados.
- Arquivos do escopo: `frontend/src/styles.css`, `frontend/tailwind.config.js`,
  `frontend/src/index.html`, `frontend/src/app/pages/app-shell/app-shell.component.ts` e
  `frontend/src/app/pages/clientes/clientes.component.ts`.
- Validações: `npm run build` — exit 0, CSS dentro dos budgets; `npm run test:ci` — 18 aprovados,
  0 falhas; `git diff --check` — exit 0. O build mantém aviso Angular NG8102 em
  `landing.component.html:142` (`s.rotulo ?? null`), não causado pelo tema. Foram reportados
  cálculos estáticos de contraste aprovados para os principais pares de texto e ação.
- Limitação: nenhuma inspeção visual em navegador foi realizada; aparência final em viewports e
  cores de estados ainda depende de conferência visual. O worktree tinha modificações prévias não
  relacionadas, preservadas durante a integração.

### 2026-12-19 — Simplificacao do formulario da demonstracao

- Objetivo: alinhar a demonstracao de pedido de venda ao hero, com um fluxo mais simples para
  escrever, gerar uma previa local e editar o texto.
- Agentes: Tech Lead integrou a interface e os testes; Agente de Testes e Qualidade revisou o diff
  final e confirmou os cenarios verificados, sem alterar arquivos.
- Arquivos do escopo: `frontend/src/app/pages/landing/landing.component.html`,
  `frontend/src/app/pages/landing/landing.component.ts`,
  `frontend/src/app/pages/landing/landing.component.css`,
  `frontend/src/app/pages/landing/landing.component.spec.ts` e `frontend/src/styles.css`.
- Decisoes: a demonstracao permanece local; exemplos preenchem o textarea sem gerar a previa; o
  valor do campo e vinculado diretamente para refletir exemplos e edicoes; `FormsModule` permanece
  para tratar o envio do formulario. Os estilos ainda usados pelos cartoes de planos foram
  preservados.
- Validacoes: `npm --prefix frontend run build` — exit 0;
  `npm --prefix frontend run test:ci -- --include=src/app/pages/landing/landing.component.spec.ts`
  — 4 aprovados, 0 falhas; `git diff --check` — exit 0; a revisao de qualidade confirmou CTA,
  previa local, exemplos, limpeza de timer, labels e responsividade.
- Limitacao: nao foi feita inspecao visual manual em navegador. Git reportou avisos de conversao
  LF/CRLF em arquivos do worktree, sem falhas de whitespace.

### 2026-12-19 — Corrigindo reload da previa da demonstracao

- Objetivo: impedir que o botao de gerar previa submeta o formulario ao navegador e recarregue a
  pagina antes de mostrar os dados reconhecidos.
- Agentes: Tech Lead ajustou o tratamento do envio e o teste; Agente de Testes e Qualidade revisou
  o diff e confirmou o cancelamento do envio, a previa local e os testes focados, sem alterar arquivos.
- Arquivos do escopo: `frontend/src/app/pages/landing/landing.component.html`,
  `frontend/src/app/pages/landing/landing.component.ts` e
  `frontend/src/app/pages/landing/landing.component.spec.ts`.
- Decisao: o evento nativo `submit` chama `interpretar($event)`, que executa `preventDefault()`
  antes da extracao local; o teste verifica que o evento foi cancelado e que a previa foi exibida.
  `FormsModule` foi removido da landing porque o formulario nao usa mais `ngModel`.
- Validacoes: `npm --prefix frontend run build` — exit 0;
  `npm --prefix frontend run test:ci -- --include=src/app/pages/landing/landing.component.spec.ts`
  — 4 aprovados, 0 falhas; `git diff --check` — exit 0.
- Limitacao: nao foi feita verificacao manual em navegador. Git reportou avisos de conversao
  LF/CRLF em arquivos do worktree, sem falhas de whitespace.

### 2026-12-20 — Expiracao de sessao por inatividade e fechamento do navegador

- Objetivo: encerrar a sessao apos 15 minutos sem atividade, exigir autenticacao nas rotas privadas
  e impedir a persistencia do cookie de refresh ao fechar o navegador.
- Agentes: Security Review identificou dois riscos MEDIUM relacionados a refresh apos inatividade
  e cookie persistente; Backend .NET tornou o cookie de refresh apenas de sessao e adicionou teste;
  Frontend Angular implementou temporizador de inatividade, verificacao ao retornar a aba e guarda
  para rotas filhas; Agente de Testes e Qualidade ainda precisa validar o diff integrado.
- Arquivos: `backend/src/VendasIA.Api/Features/Auth/Auth.cs`,
  `backend/tests/VendasIA.Tests/Integration/SegurancaApiTests.cs`,
  `frontend/src/app/app.routes.ts`, `frontend/src/app/core/auth.service.ts`,
  `frontend/src/app/core/interceptores.ts` e os testes novos
  `frontend/src/app/core/auth.service.spec.ts` e
  `frontend/src/app/core/rotas-autenticacao.spec.ts`.
- Decisoes: o cookie HttpOnly nao define `Expires`/`MaxAge`; o frontend encerra a sessao aos
  15 minutos e nao considera renovacao de token como atividade; `/app` e seus filhos exigem
  autenticacao e a API mantem a politica global de autorizacao. O monitoramento de inatividade e
  por aba; atividade em outra aba nao estende o prazo desta.
- Validacoes reportadas pelos especialistas: `npm run build` e `npm run test:ci` passaram
  (30 testes); testes focados do frontend passaram (8 testes); os testes de integracao .NET
  selecionados passaram (2 testes); `git diff --check` sem erros de whitespace.
- Limitacao: a revisao de seguranca recebida cobriu autenticacao/sessao e nao constitui uma
  auditoria abrangente de todas as areas da aplicacao. Restauracao de sessoes pelo navegador pode
  variar; cookies sem expiracao sao cookies de sessao, mas alguns navegadores podem restaurar a
  sessao anterior.

### 2026-12-20 — Validacao final de autenticacao e revisao de seguranca

- Agentes: Agente de Testes e Qualidade validou o diff final e identificou que restaurar uma sessao
  pouco antes do limite poderia reiniciar o prazo. O Tech Lead preservou o timestamp de atividade e
  adicionou um teste de regressao; o agente confirmou o resultado final. Security Review realizou
  uma revisao abrangente do codigo da aplicacao e nao encontrou vulnerabilidades adicionais.
- Validacoes finais: 11 testes Angular focados aprovados; `npm run build` concluido; 2 testes de
  integracao .NET selecionados aprovados; `git diff --check` sem erros de whitespace. A API privada
  continua retornando 401 sem token e o cookie de login nao tem `Expires`/`Max-Age`.
- Pendencias: nao houve teste manual em navegador real; algumas configuracoes podem restaurar
  cookies ou `sessionStorage` ao reabrir/duplicar abas. A validacao da rota privada cobriu um
  endpoint representativo, nao todos os endpoints individualmente.

### 2026-12-20 — Escopo das revisoes de seguranca

- A limitacao registrada na entrada anterior descreve a primeira revisao, focada em autenticacao e
  sessao. Uma revisao repo-wide subsequente foi solicitada; o Security Review nao reportou achados
  adicionais nas categorias e no codigo de aplicacao revisados. Nenhuma alteracao extra de codigo
  foi indicada por esse relatorio.

### 2026-12-20 — Exibicao imediata de cliente cadastrado

- Objetivo: corrigir a carteira de clientes para exibir o cadastro recem-criado sem depender de
  atualizar manualmente a pagina.
- Diagnostico: a API persiste o cliente e a listagem faz consultas sem cache; no frontend, o sucesso
  mantinha busca/filtro anteriores, abria imediatamente a aba de perfil e respostas antigas de
  consultas concorrentes podiam sobrescrever a listagem atualizada.
- Decisoes: apos criar, a tela volta para a aba Lista, pesquisa pelo nome retornado e limpa o filtro
  de produto; respostas de consultas antigas sao ignoradas. O teste de integracao confirma que um
  cliente aparece no GET imediatamente depois do POST.
- Arquivos: `frontend/src/app/pages/clientes/clientes.component.ts`,
  `frontend/src/app/pages/clientes/clientes.component.spec.ts` e
  `backend/tests/VendasIA.Tests/Integration/SegurancaApiTests.cs`.
- Validacoes executadas pelo Tech Lead: teste focado de listagem Angular — 1 aprovado; `npm run
  build` — concluido; teste de integracao `Cliente_de_outro_vendedor_retorna_404` — 1 aprovado.
  Validacao final do Agente de Testes e Qualidade solicitada.

### 2026-12-20 — QA da listagem imediata de clientes

- Agente de Testes e Qualidade validou o fluxo de cadastro/lista, a protecao contra respostas GET
  antigas e o endpoint real POST/GET com PostgreSQL em Testcontainers. A assercao de integracao foi
  ampliada para verificar que o ID retornado pelo cadastro aparece em `itens`.
- Resultado final: spec focado Angular — 1 aprovado; build Angular — concluido; teste de
  integracao — 1 aprovado, 0 falhas; `git diff --check` — exit 0. Sem validacao manual em navegador.

### 2026-12-20 — Exibicao das categorias compradas na carteira de clientes

- Objetivo: mostrar na listagem de clientes os tipos de produto associados às compras efetivamente
  registradas.
- Decisoes: a API retorna `categoriasCompradas` com nomes distintos apenas para os clientes da
  página consultada; clientes sem vendas recebem lista vazia. A interface exibe todas as categorias
  e informa “Sem compras” quando não há dados. Categoria comprada permanece derivada das vendas,
  não como campo de entrada do cadastro do cliente.
- Agentes: Especialista Backend .NET implementou contrato, consulta em lote e teste de integração;
  Engenheiro Frontend Angular atualizou modelo, renderização e teste, ajustando o tipo usado na tela
  de venda manual para os campos necessários.
- Arquivos: `backend/src/VendasIA.Api/Features/Clientes/ClientesContratos.cs`,
  `backend/src/VendasIA.Api/Features/Clientes/ServicoClientes.cs`,
  `backend/tests/VendasIA.Tests/Integration/SegurancaApiTests.cs`,
  `frontend/src/app/core/modelos.ts`, `frontend/src/app/pages/clientes/clientes.component.ts`,
  `frontend/src/app/pages/clientes/clientes.component.spec.ts` e
  `frontend/src/app/pages/vendas/venda-manual.component.ts`.
- Validacoes dos especialistas: integração PostgreSQL — 2 aprovados, 0 falhas; spec Angular focado
  — 1 aprovado; build Angular concluído; `git diff --check` sem erros. O Tech Lead ajustou o
  `colspan` da linha vazia após a inclusão da coluna. Validação final do Agente de Testes e Qualidade
  solicitada.
- Pendencias: não foi feita validação visual em navegador; `package-lock.json` não rastreado
  preexistente foi preservado sem leitura ou alteração.

### 2026-12-20 — Tornando explícito o estado sem compras

- Objetivo: concluir a acessibilidade do estado vazio na coluna de categorias compradas e proteger
  o contrato de cadastro.
- Revisao: o Agente de Testes e Qualidade considerou inconclusivo um `aria-label` aplicado a um
  `span` genérico. O Tech Lead substituiu o traço por texto visível “Sem compras” e adicionou uma
  asserção para garantir que o cadastro não envie o campo `categoria`, ausente do contrato da API.
- Arquivos: `frontend/src/app/pages/clientes/clientes.component.ts`,
  `frontend/src/app/pages/clientes/clientes.component.spec.ts` e `docs/AGENTES-IA.md`.
- Validacoes executadas pelo Tech Lead: spec Angular focado — 1 aprovado; `npm run build` —
  concluído. A integração .NET focada da etapa anterior — 2 aprovados. Validação de acompanhamento
  do Agente de Testes e Qualidade solicitada para o diff atualizado.

### 2026-12-20 — Atualizando o ambiente local da carteira

- Objetivo: investigar a tela que deixou de exibir corretamente a lista depois da atualização.
- Diagnostico: no Docker Compose de desenvolvimento, o serviço `web` estava parado com código 255
  havia seis horas e a API ainda usava um container criado seis horas antes das alterações.
- Acao: reconstruída e iniciada a API e reiniciado o serviço web com `docker compose -f
  docker-compose.dev.yml up -d --build api web`; o banco foi mantido.
- Resultado: API `/health/ready` e página web em `http://localhost:4200/` responderam HTTP 200; os
  três serviços aparecem ativos. A captura anterior provavelmente refletia a interface/servidor
  desatualizados. O usuário deve recarregar a aplicação local para confirmar visualmente.
- Limitacao: não consultei dados de clientes nem validei visualmente uma sessão autenticada; a
  quantidade de clientes reais permanece sem verificação nesta investigação.

### 2026-12-20 — Validacao final das categorias compradas

- Agente de Testes e Qualidade revisou o diff final e confirmou o texto visível “Sem compras”, o
  payload de cadastro sem o campo `categoria`, a consulta agregada por página e o isolamento por
  vendedor.
- Resultados: integração .NET focada — 2 aprovados, 0 falhas; spec Angular focado — 1 aprovado;
  build Angular — concluído; `git diff --check` — exit 0.
- Limitacoes: sem validação visual autenticada ou consulta de dados reais de clientes; N+1 foi
  verificado pelo desenho da consulta, sem instrumentação SQL. A suíte completa e o build de CI
  não foram executados.
