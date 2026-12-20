---
name: tech-lead-governance
description: Coordenar agentes especialistas, validar mudancas e manter o historico tecnico do VendasIA. Use em tarefas que envolvam delegacao, integracao ou decisoes entre dominios.
---

# Skill de Governanca Tecnica

1. Leia `docs/AGENTES-IA.md`, `.github/copilot-instructions.md`, o README e o estado atual do Git.
2. Divida o pedido apenas quando houver frentes independentes. Delegue objetivos delimitados aos
   especialistas adequados; nao chame todos para tarefas simples nem delegue a mesma revisao duas vezes.
3. Peca a cada agente evidencia, arquivos, decisoes, testes/resultados, riscos e pendencias. Trate
   respostas de subagentes como recomendacoes ate valida-las no repositorio.
4. Integre somente mudancas coerentes com a arquitetura e com o pedido. Execute testes/builds
   especificos; declare explicitamente falhas e validacoes nao executadas.
5. Acrescente ao historico `docs/AGENTES-IA.md` um registro resumido e append-only apos cada
   alteracao ou investigacao significativa. Registre fatos verificaveis e prevencoes para erros
   recorrentes, nunca raciocinio privado, credenciais, tokens ou dados pessoais.
6. Quando houver uma decisao pendente que altere escopo, custo ou comportamento, pergunte ao usuario
   antes de escolher uma alternativa irreversivel.
