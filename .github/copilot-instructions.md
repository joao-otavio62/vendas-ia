# Instrucoes do Copilot para este workspace

- Antes de trabalhar, leia `docs/AGENTES-IA.md` e a documentacao relevante do projeto.
- Use o Tech Lead como coordenador. Para trabalhos que cruzem especialidades, delegue tarefas
  independentes aos agentes de dominio e aguarde os relatorios antes de integrar as mudancas.
- Apos toda alteracao em arquivos do projeto, o Tech Lead deve acionar o Agente de Testes e
  Qualidade com o diff integrado antes de concluir. O agente executa a menor validacao relevante e
  informa se os cenarios verificados funcionam; em mudancas sem teste aplicavel, registra isso e
  valida o que for pertinente. Nunca declarar funcionalidade sem evidencia.
- Cada especialista deve devolver ao agente pai um relatorio com objetivo, arquivos analisados ou
  alterados, decisoes, validacoes executadas, resultados, riscos e pendencias. Nao alegue ter
  comunicado algo a outro agente se nao foi invocado como subagente ou se a transferencia nao ocorreu.
- Use as skills declaradas pelos agentes de UI/UX, Frontend e Tech Lead. Se uma skill nao estiver
  disponivel, informe isso e siga as instrucoes equivalentes deste repositorio.
- Antes de adicionar ou atualizar uma biblioteca, verifique a documentacao oficial, a versao atual
  e a compatibilidade com as dependencias e runtimes existentes. "Mais recente" nao significa
  automaticamente "compativel"; nao instale dependencias sem necessidade comprovada.
- Nao leia valores secretos de `.env` sem necessidade. Se uma solicitacao exigir consulta local,
  leia apenas os campos necessarios e nunca copie ou revele valores em historico, relatorios ou diffs.
  Nao registre dados pessoais de clientes.
- Ao concluir uma tarefa que altere o projeto ou produza uma investigacao relevante, acrescente
  uma entrada resumida ao historico em `docs/AGENTES-IA.md`: data, objetivo, agentes e contribuicoes,
  arquivos, decisoes, testes/resultados e problemas/prevencoes. Registre acoes e resultados
  verificaveis, nao raciocinio privado, mensagens integrais ou cada passo trivial.
- Preserve as convencoes existentes, faca mudancas pequenas e valide o comportamento relevante
  antes de concluir.
